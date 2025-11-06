

import React, { useState, useEffect, createContext, useContext, useCallback, useMemo, useRef } from 'react';
import { searchBrandsByCode, searchParts, createOrder, getOrders, getOrderItems, getStatuses, getBalance, getPayers, getRosskoCheckoutDetails, createRosskoOrder, getSupplierConfigs, getRosskoDeliveryWaves, getMarkupRules, getRoundingOption, getSearchSettings } from './services/apiService';
// FIX: Import the View type from the shared types file.
import type { Brand, Part, CartItem, Order, OrderItem, Status, Balance, Payer, RosskoCheckoutDetails, SearchPerformanceMetric, RosskoDelivery, SupplierConfig, RosskoDeliveryAddress, RosskoDeliveryType, MarkupRule, RoundingOption, SearchSettings, ClientBasket, PartGroupType, UserProfile, View } from './types';
import { SearchIcon, CartIcon, Spinner, CloseIcon, HistoryIcon, ChevronIcon, StarIcon, CameraIcon, InfoIcon, StatsIcon, ReturnIcon, RibbonIcon, WarningIcon, FastTruckIcon, FilterIcon, SortIcon, TruckIcon, TrashIcon, BoxHeartIcon, WalletIcon, SettingsIcon, CalendarIcon, EyeIcon, EyeSlashIcon, UsersIcon, PhoneIcon, RefreshIcon, LogoutIcon, UserCircleIcon, KeyIcon } from './components/icons';
import BalanceComponent from './components/BalanceComponent';
import SettingsComponent from './components/SettingsComponent';
import CalendarComponent from './components/CalendarComponent';
import ErrorConsole from './components/ErrorConsole';
import DeliveryBoardComponent from './components/DeliveryBoardComponent';
import ClientBasketsComponent from './components/ClientBasketsComponent';
import { DEFAULT_DELIVERY_KEY, DELIVERY_OPTIONS } from './constants';
import { db, auth } from './firebase';
import { collection, getDocs, addDoc, deleteDoc, doc, updateDoc, serverTimestamp, Timestamp, query, orderBy, getDoc, setDoc, where } from 'firebase/firestore';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, User, createUserWithEmailAndPassword, updatePassword } from 'firebase/auth';

const monthNames = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

export const formatDeliveryDateTime = (dateTimeStr: string | null): string | null => {
  if (!dateTimeStr) return null;
  
  const date = new Date(dateTimeStr.replace(' ', 'T'));
  
  if (!isNaN(date.getTime()) && dateTimeStr.includes('-')) {
    const day = date.getDate();
    const month = monthNames[date.getMonth()];
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${day} ${month} до ${hours}:${minutes}`;
  }
  
  return dateTimeStr;
};

export const formatRosskoDeliveryTime = (startStr: string | null | undefined, endStr: string | null): string | null => {
  if (!startStr || !endStr) return null;

  try {
    const startDate = new Date(startStr.replace(' ', 'T'));
    const endDate = new Date(endStr.replace(' ', 'T'));

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) return null;
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const checkDate = new Date(startDate);
    checkDate.setHours(0, 0, 0, 0);

    let dayString = '';
    if (checkDate.getTime() === today.getTime()) {
      dayString = 'Сегодня';
    } else if (checkDate.getTime() === tomorrow.getTime()) {
      dayString = 'Завтра';
    } else {
      const day = startDate.getDate();
      const month = monthNames[startDate.getMonth()];
      dayString = `${day}\u00A0${month}`; // Non-breaking space
    }

    const startHours = startDate.getHours().toString().padStart(2, '0');
    const startMinutes = startDate.getMinutes().toString().padStart(2, '0');
    
    const endHours = endDate.getHours().toString().padStart(2, '0');
    const endMinutes = endDate.getMinutes().toString().padStart(2, '0');

    return `${dayString} c\u00A0${startHours}:${startMinutes} до\u00A0${endHours}:${endMinutes}`;
  } catch (e) {
    console.error("Error formatting Rossko delivery time", e);
    return null;
  }
};

export const formatOrderBeforeTime = (dateTimeStr: string | null): string | null => {
    if (!dateTimeStr) return null;
    const parts = dateTimeStr.split(' ');
    if (parts.length < 2) return dateTimeStr;

    const datePart = parts[0];
    const timePart = parts[1].substring(0, 5);

    const dateComponents = datePart.split('-');
    if (dateComponents.length !== 3) {
      return `При заказе ${datePart} до ${timePart}`;
    }
    
    const year = dateComponents[0].substring(2);
    const month = dateComponents[1];
    const day = dateComponents[2];
    
    const formattedDate = `${day}.${month}.${year}`;

    return `При заказе ${formattedDate} до ${timePart}`;
};

export const isFastDelivery = (deliveryTimeStr: string | null): boolean => {
    if (!deliveryTimeStr) return false;
    
    const deliveryDate = new Date(deliveryTimeStr.replace(' ', 'T'));
    if (isNaN(deliveryDate.getTime())) return false;
    
    const now = new Date();
    const hoursDifference = (deliveryDate.getTime() - now.getTime()) / (1000 * 60 * 60);
    
    // Считаем доставку быстрой, если она в течение следующих 24 часов.
    return hoursDifference > 0 && hoursDifference <= 24;
};

// Auth Context
interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUser(user); // Устанавливаем пользователя немедленно
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
              setUserProfile(userDocSnap.data() as UserProfile);
          } else {
              // Логика создания нового профиля
              const usersCollection = collection(db, 'users');
              const adminQuery = query(usersCollection, where("role", "==", "admin"));
              const adminSnapshot = await getDocs(adminQuery);
              const role = adminSnapshot.empty ? 'admin' : 'employee';

              const newUserProfile: UserProfile = {
                  uid: user.uid,
                  email: user.email!,
                  role: role,
                  createdAt: serverTimestamp(),
              };
              await setDoc(userDocRef, newUserProfile);
              setUserProfile(newUserProfile);
          }
        } catch (error) {
          console.error("Ошибка при загрузке профиля пользователя:", error);
          // Если загрузка профиля не удалась, пользователь все равно остается в системе.
          // Приложение может работать с null-профилем.
          setUserProfile(null);
        } finally {
           setLoading(false);
        }
      } else {
        // Пользователь вышел
        setUser(null);
        setUserProfile(null);
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const value = { user, userProfile, loading };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// Login Component
const LoginComponent: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: any) {
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        setError('Неправильный email или пароль.');
      } else {
        setError('Произошла ошибка. Попробуйте снова.');
      }
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100">
      <div className="w-full max-w-md p-8 space-y-6 bg-white rounded-lg shadow-md">
        <h1 className="text-2xl font-bold text-center text-gray-800">Вход в систему</h1>
        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">Пароль</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          {error && <p className="text-sm text-red-600 text-center">{error}</p>}
          <div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-blue-400"
            >
              {isLoading ? <Spinner className="w-5 h-5" /> : 'Войти'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Performance Report Modal Components
const PerformanceCard: React.FC<{ metric: SearchPerformanceMetric; maxTime: number }> = ({ metric, maxTime }) => {
    const timeInSeconds = (metric.time / 1000).toFixed(2);
    const isSlow = metric.time > 2000 && metric.time <= 5000;
    const isVerySlow = metric.time > 5000;
    const barWidth = maxTime > 0 ? (metric.time / maxTime) * 100 : 0;

    let barColor = 'bg-blue-500';
    if (isVerySlow) barColor = 'bg-red-500';
    else if (isSlow) barColor = 'bg-yellow-400';

    let timeColor = 'text-gray-500';
    if (isVerySlow) timeColor = 'text-red-600 font-bold';
    else if (isSlow) timeColor = 'text-yellow-600 font-bold';

    return (
        <div className={`p-4 border rounded-lg ${metric.status === 'error' ? 'bg-red-50 border-red-200' : 'bg-white'}`}>
            <div className="flex justify-between items-center mb-2">
                <span className="font-semibold text-gray-800">{metric.supplier}</span>
                {metric.status === 'success' ? (
                    <span className="text-sm text-gray-600">Найдено: <span className="font-bold">{metric.count}</span></span>
                ) : (
                    <span className="text-sm font-bold text-red-600">Ошибка</span>
                )}
            </div>
            
            {metric.status === 'success' ? (
                <div>
                    <div className={`flex justify-between items-center text-xs mb-1 ${timeColor}`}>
                        <span>{timeInSeconds} с</span>
                    </div>
                    <div className="flex-grow bg-gray-200 rounded-full h-2">
                        <div
                            className={`h-2 rounded-full ${barColor}`}
                            style={{ width: `${barWidth}%` }}
                        ></div>
                    </div>
                </div>
            ) : (
                 <p className="text-xs text-red-500 truncate" title={metric.error}>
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
            <h3 className="text-lg font-bold text-gray-800 mb-1">{title}</h3>
            <p className="text-sm text-gray-500 mb-4">Всего найдено: <span className="font-semibold">{totalCount}</span></p>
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
            <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b">
                    <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
                        <StatsIcon className="w-6 h-6 text-blue-600"/>
                        Отчет о производительности поиска
                    </h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <CloseIcon className="w-6 h-6" />
                    </button>
                </div>
                <div className="p-6 overflow-y-auto space-y-8">
                    <PerformanceSection title="Поиск брендов" metrics={performanceData?.brands || []} />
                    <PerformanceSection title="Поиск деталей" metrics={performanceData?.parts || []} />
                </div>
                <div className="p-4 border-t bg-gray-50 rounded-b-lg">
                    <div className="flex justify-end items-center">
                        <span className="text-sm font-medium text-gray-600">Общее время поиска:</span>
                        <span className="font-bold text-lg text-gray-800 ml-2">{totalTimeInSeconds} с</span>
                    </div>
                </div>
            </div>
        </div>
    );
};


// Cart Context
interface CartContextType {
  cart: CartItem[];
  addToCart: (part: Part, quantity: number) => void;
  removeFromCart: (offer_key: string) => void;
  updateQuantity: (offer_key: string, quantity: number) => void;
  clearCart: () => void;
  loadCart: (items: Part[]) => void;
  cartCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};

type CartProviderProps = {
  children: React.ReactNode;
};

const CartProvider: React.FC<CartProviderProps> = ({ children }) => {
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const savedCart = localStorage.getItem('cart');
      return savedCart ? JSON.parse(savedCart) : [];
    } catch (error) {
      console.error('Could not parse cart from localStorage', error);
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(cart));
  }, [cart]);

  const addToCart = useCallback((part: Part, quantity: number) => {
    setCart(prevCart => {
      const existingItem = prevCart.find(item => item.offer_key === part.offer_key);
      if (existingItem) {
        return prevCart.map(item =>
          item.offer_key === part.offer_key
            ? { ...item, quantity: quantity }
            : item
        );
      }
      return [...prevCart, { ...part, quantity }];
    });
  }, []);

  const removeFromCart = useCallback((offer_key: string) => {
    setCart(prevCart => prevCart.filter(item => item.offer_key !== offer_key));
  }, []);

  const updateQuantity = useCallback((offer_key: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(offer_key);
    } else {
      setCart(prevCart =>
        prevCart.map(item =>
          item.offer_key === offer_key ? { ...item, quantity } : item
        )
      );
    }
  }, [removeFromCart]);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const loadCart = useCallback((items: Part[]) => {
    const newCartItems = items.map(item => ({ ...item, quantity: 1 }));
    setCart(newCartItems);
  }, []);

  const cartCount = useMemo(() => cart.reduce((count, item) => count + item.quantity, 0), [cart]);

  const value = { cart, addToCart, removeFromCart, updateQuantity, clearCart, loadCart, cartCount };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

// Favorites Context
interface FavoritesContextType {
  favorites: Part[];
  addFavorite: (part: Part) => void;
  removeFavorite: (offer_key: string) => void;
  isFavorite: (offer_key: string) => boolean;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

export const useFavorites = () => {
  const context = useContext(FavoritesContext);
  if (!context) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return context;
}

const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [favorites, setFavorites] = useState<Part[]>(() => {
    try {
      const savedFavorites = localStorage.getItem('favorites');
      return savedFavorites ? JSON.parse(savedFavorites) : [];
    } catch (error) {
      console.error('Could not parse favorites from localStorage', error);
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('favorites', JSON.stringify(favorites));
  }, [favorites]);

  const addFavorite = useCallback((part: Part) => {
    setFavorites(prev => [...prev, part]);
  }, []);

  const removeFavorite = useCallback((offer_key: string) => {
    setFavorites(prev => prev.filter(item => item.offer_key !== offer_key));
  }, []);

  const isFavorite = useCallback((offer_key: string) => {
    return favorites.some(item => item.offer_key === offer_key);
  }, [favorites]);

  const value = { favorites, addFavorite, removeFavorite, isFavorite };

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
};

// Statuses Context
interface StatusesContextType {
  statuses: Map<number, Status>;
  isLoading: boolean;
  error: string | null;
}

const StatusesContext = createContext<StatusesContextType | undefined>(undefined);

const useStatuses = () => {
  const context = useContext(StatusesContext);
  if (!context) {
    throw new Error('useStatuses must be used within a StatusesProvider');
  }
  return context;
};

const StatusesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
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


// Custom hook for dropdowns
const useDropdown = (initialState = false) => {
    const [isOpen, setIsOpen] = useState(initialState);
    const ref = useRef<HTMLDivElement>(null);

    const handleClickOutside = useCallback((event: MouseEvent) => {
        if (ref.current && !ref.current.contains(event.target as Node)) {
            setIsOpen(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        } else {
            document.removeEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen, handleClickOutside]);

    return { ref, isOpen, setIsOpen };
};


// Main Components
// FIX: Remove local View type definition as it's now imported from types.ts
const NavigationBar = ({ onNavigate, currentView, user, userProfile }: { onNavigate: (view: View) => void; currentView: View; user: User | null; userProfile: UserProfile | null }) => {
    const { cartCount } = useCart();

    const handleLogout = async () => {
        try {
            await signOut(auth);
        } catch (error) {
            console.error("Ошибка выхода: ", error);
        }
    };

    const linkClasses = (view: View) => `flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
        currentView === view
            ? 'bg-blue-600 text-white shadow-sm'
            : 'text-gray-600 hover:bg-gray-200'
    }`;

    return (
        <nav className="bg-white/80 backdrop-blur-lg shadow-sm mb-6 sticky top-0 z-30 border-b">
            <div className="container mx-auto px-4">
                <div className="flex justify-between items-center h-16">
                    <div className="flex items-center space-x-2">
                         <button onClick={() => onNavigate('search')} className="text-xl font-bold text-gray-800 tracking-tight">
                            АВТОЗАПЧАСТИ
                        </button>
                    </div>
                    <div className="flex items-center space-x-1 sm:space-x-2">
                        <button onClick={() => onNavigate('search')} className={linkClasses('search')}>
                            <SearchIcon className="w-5 h-5" />
                            <span className="hidden sm:inline">Поиск</span>
                        </button>
                         <button onClick={() => onNavigate('favorites')} className={linkClasses('favorites')}>
                            <BoxHeartIcon className="w-5 h-5" filled={currentView === 'favorites'} />
                            <span className="hidden sm:inline">Избранное</span>
                        </button>
                        <button onClick={() => onNavigate('client-baskets')} className={linkClasses('client-baskets')}>
                            <UsersIcon className="w-5 h-5" />
                            <span className="hidden sm:inline">Клиенты</span>
                        </button>
                        <button onClick={() => onNavigate('orders')} className={linkClasses('orders')}>
                             <HistoryIcon className="w-5 h-5" />
                            <span className="hidden sm:inline">Заказы</span>
                        </button>
                        <button onClick={() => onNavigate('delivery-board')} className={linkClasses('delivery-board')}>
                            <TruckIcon className="w-5 h-5" />
                            <span className="hidden sm:inline">Доставки</span>
                        </button>
                        <button onClick={() => onNavigate('finances')} className={linkClasses('finances')}>
                            <WalletIcon className="w-5 h-5" />
                            <span className="hidden sm:inline">Финансы</span>
                        </button>
                        <button onClick={() => onNavigate('cart')} className={`${linkClasses('cart')} relative`}>
                            <CartIcon className="w-5 h-5" />
                             <span className="hidden sm:inline">Корзина</span>
                            {cartCount > 0 && (
                                <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center border-2 border-white">
                                    {cartCount}
                                </span>
                            )}
                        </button>
                        <div className="h-6 border-l border-gray-200 mx-1"></div>
                        {userProfile?.role === 'admin' && (
                            <button onClick={() => onNavigate('employees')} className={linkClasses('employees')}>
                                <UsersIcon className="w-5 h-5" />
                                <span className="hidden sm:inline">Сотрудники</span>
                            </button>
                        )}
                        <button onClick={() => onNavigate('settings')} className={linkClasses('settings')}>
                            <SettingsIcon className="w-5 h-5" />
                            <span className="hidden sm:inline">Настройки</span>
                        </button>
                        {user && (
                            <div className="flex items-center pl-2 gap-2" title={`Вы вошли как ${user.email}`}>
                                <div className="hidden md:flex flex-col text-right">
                                    <span className="text-xs font-medium text-gray-700 truncate">{user.email}</span>
                                </div>
                                <button onClick={() => onNavigate('profile')} className={linkClasses('profile')} title="Мой профиль">
                                    <UserCircleIcon className="w-6 h-6"/>
                                </button>
                            </div>
                        )}
                        <button onClick={handleLogout} className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors text-gray-600 hover:bg-gray-200" title="Выйти">
                            <LogoutIcon className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </div>
        </nav>
    );
};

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
        <div className="absolute right-0 mt-2 w-80 bg-white border rounded-md shadow-lg z-20">
            <form onSubmit={handleSave}>
                <div className="p-4 border-b">
                    <h3 className="font-semibold text-gray-800">Настройка поиска</h3>
                </div>
                <div className="p-4 space-y-4">
                    <div>
                        <label htmlFor="max-price-offers" className="block text-sm font-medium text-gray-700">Макс. кол-во предложений с мин. ценой</label>
                        <input
                            type="number"
                            id="max-price-offers"
                            value={localSettings.maxPriceOffers}
                            onChange={(e) => handleChange('maxPriceOffers', e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-md mt-1"
                            min="0"
                        />
                        <p className="text-xs text-gray-500 mt-1">(0 - не ограничивать)</p>
                    </div>
                    <div>
                        <label htmlFor="max-delivery-offers" className="block text-sm font-medium text-gray-700">Макс. кол-во предложений с мин. сроком</label>
                        <input
                            type="number"
                            id="max-delivery-offers"
                            value={localSettings.maxDeliveryOffers}
                            onChange={(e) => handleChange('maxDeliveryOffers', e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-md mt-1"
                            min="0"
                        />
                        <p className="text-xs text-gray-500 mt-1">(0 - не ограничивать)</p>
                    </div>
                    <div>
                        <label htmlFor="request-timeout" className="block text-sm font-medium text-gray-700">Таймаут запроса от поставщика, с</label>
                        <input
                            type="number"
                            id="request-timeout"
                            value={localSettings.requestTimeout}
                            onChange={(e) => handleChange('requestTimeout', e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-md mt-1"
                            min="0"
                        />
                        <p className="text-xs text-gray-500 mt-1">(0 - не ограничивать, по умолч. 15с)</p>
                    </div>
                </div>
                <div className="p-3 bg-gray-50 border-t text-right">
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
            className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-[#707275]"
            autoComplete="off"
          />
          {isSuggestionsVisible && suggestions.length > 0 && (
            <ul ref={suggestionsRef} className="absolute z-10 w-full bg-white border border-gray-300 rounded-md mt-1 shadow-lg max-h-60 overflow-y-auto">
              {suggestions.map((item, index) => (
                <li
                  key={index}
                  className="px-4 py-2 hover:bg-gray-100 cursor-pointer text-[#707275]"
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
                className="p-2 border border-gray-300 rounded-md text-gray-600 hover:bg-gray-100"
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

      {error && <p className="text-red-500 text-center p-4 bg-red-50 rounded-md mb-4">{error}</p>}

      {brandSearchErrors.length > 0 && (
          <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-4 my-4 rounded-md" role="alert">
              <p className="font-bold">Возникли ошибки при поиске по некоторым поставщикам:</p>
              <ul className="mt-2 list-disc list-inside text-sm">
                  {brandSearchErrors.map(e => <li key={e.supplier}>{e.error}</li>)}
              </ul>
          </div>
      )}

      {brands && (
        <div>
          <h3 className="font-semibold text-lg mb-2 text-[#707275]">Выберите бренд:</h3>
          <div className="flex flex-wrap gap-2">
            {brands.map(brand => (
              <button
                key={brand.code}
                onClick={() => handleBrandSelect(brand)}
                disabled={isLoading}
                className="px-4 py-2 bg-gray-200 text-[#707275] rounded-md hover:bg-gray-300 disabled:bg-gray-100"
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

export const formatPrice = (price: string | number) => {
  const num = typeof price === 'string' ? parseFloat(price) : price;
  if (isNaN(num)) return price;
  return num.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};


interface PartRowProps {
  part: Part & { sellingPrice?: number; isStale?: boolean };
  isBestOffer: boolean;
  onRemove?: (offer_key: string) => void;
  supplierConfigs: SupplierConfig[];
  showSensitiveData: boolean;
}

interface IconWithTooltipProps {
  children: React.ReactNode;
  tooltipText: string;
}

export const IconWithTooltip: React.FC<IconWithTooltipProps> = ({ children, tooltipText }) => {
  return (
    <div className="relative group flex justify-center items-center">
      {children}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max px-2 py-1 bg-gray-800 text-white text-xs rounded-md shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-300 whitespace-nowrap z-10 pointer-events-none">
        {tooltipText}
        <svg className="absolute text-gray-800 h-2 w-full left-0 top-full" x="0px" y="0px" viewBox="0 0 255 255">
          <polygon className="fill-current" points="0,0 127.5,127.5 255,0"/>
        </svg>
      </div>
    </div>
  );
};

export const QuantityInput = ({
  value,
  onChange,
  min = 0,
  max = 99,
  step = 1,
  disabled = false,
}: {
  value: number;
  onChange: (newValue: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) => {
  const handleDecrement = () => {
    const newValue = Math.max(min, value - step);
    onChange(newValue);
  };

  const handleIncrement = () => {
    // If current value is 0, first increment should be the step value itself (minimum order quantity)
    const newValue = value === 0 ? step : value + step;
    onChange(Math.min(max, newValue));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value;
    if (rawValue === '') {
        onChange(0); // If user clears input, it means quantity 0
        return;
    }
    let newValue = parseInt(rawValue, 10);
    // If input is not a number (e.g., "abc"), do nothing, wait for blur or next valid input
    if (!isNaN(newValue)) {
      onChange(newValue);
    }
  };

  const handleBlur = () => {
    let newValue = value;
    
    if (newValue < min) {
      newValue = 0; 
    } else if (newValue > max) {
      newValue = max; // Cap at max
    }
    
    // Ensure value is a multiple of step if it's not 0
    if (newValue > 0) {
      const remainder = newValue % step;
      if (remainder !== 0) {
          // Round down to the nearest valid step
          newValue = newValue - remainder;
      }
    }
    
    if (newValue !== value) {
        onChange(newValue);
    }
  };

  return (
    <div className={`flex items-center h-9 relative isolate ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}>
      <button
        type="button"
        onClick={handleDecrement}
        disabled={disabled || value <= min}
        className="w-9 h-full flex items-center justify-center bg-white border border-gray-300 rounded-l-md text-gray-600 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:z-10"
        aria-label="Уменьшить количество"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg>
      </button>
      <input
        type="text"
        value={value === 0 ? '' : value}
        placeholder="0"
        onChange={handleInputChange}
        onBlur={handleBlur}
        disabled={disabled}
        className="w-12 h-full text-center font-semibold text-gray-800 bg-white border-t border-b border-gray-300 -ml-px focus:outline-none focus:ring-2 focus:ring-blue-500 focus:z-10 relative placeholder-gray-400"
        aria-live="polite"
      />
      <button
        type="button"
        onClick={handleIncrement}
        disabled={disabled || value >= max}
        className="w-9 h-full flex items-center justify-center bg-white border border-gray-300 rounded-r-md text-gray-600 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors -ml-px focus:outline-none focus:ring-2 focus:ring-blue-500 focus:z-10"
        aria-label="Увеличить количество"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
      </button>
    </div>
  );
};


export const PartRow: React.FC<PartRowProps> = ({ part, isBestOffer, onRemove, supplierConfigs, showSensitiveData }) => {
  const { cart, addToCart, removeFromCart, updateQuantity } = useCart();
  const { addFavorite, removeFavorite, isFavorite } = useFavorites();
  const packing = parseInt(part.packing, 10) || 1;
  
  const itemInCart = useMemo(() => cart.find(item => item.offer_key === part.offer_key), [cart, part.offer_key]);
  const isFavorited = isFavorite(part.offer_key);
  const supplierConfig = useMemo(() => supplierConfigs.find(c => c.name === part.supplier), [supplierConfigs, part.supplier]);

  const [quantity, setQuantity] = useState(itemInCart ? itemInCart.quantity : 0);

  useEffect(() => {
    // If the part is a CartItem, its quantity is the source of truth.
    const currentQuantity = 'quantity' in part ? (part as CartItem).quantity : (itemInCart ? itemInCart.quantity : 0);
    setQuantity(currentQuantity);
  }, [itemInCart, part]);

  const handleQuantityChange = (newQuantity: number) => {
    // In cart view, `updateQuantity` is used directly.
    if (onRemove) {
        updateQuantity(part.offer_key, newQuantity);
    } else { // In search view
        setQuantity(newQuantity);
        if (newQuantity > 0) {
            addToCart(part, newQuantity);
        } else {
            removeFromCart(part.offer_key);
        }
    }
  };

  const toggleFavorite = () => {
    if (isFavorited) {
      removeFavorite(part.offer_key);
    } else {
      addFavorite(part);
    }
  };


  const rowClasses = `flex items-center justify-between p-3 border-t border-gray-200 first:border-t-0 ${isBestOffer ? 'bg-green-50' : 'bg-white'} ${part.isStale ? 'opacity-70' : ''}`;
  
  const formattedDeliveryTime = formatDeliveryDateTime(part.delivery_time_max || part.delivery_time);
  const formattedRosskoTime = formatRosskoDeliveryTime(part.delivery_time_start, part.delivery_time_max);
  const formattedOrderBeforeTime = formatOrderBeforeTime(part.order_before);
  const fastDelivery = isFastDelivery(part.delivery_time);

  return (
    <div className={rowClasses}>
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <div className="flex flex-col items-center gap-2 text-gray-500">
           <button onClick={toggleFavorite} className="transition-colors hover:text-blue-500" title={isFavorited ? "Удалить из избранного" : "Добавить в избранное"}>
            <BoxHeartIcon className={`w-5 h-5 ${isFavorited ? 'text-blue-600' : ''}`} filled={isFavorited} />
           </button>
          <CameraIcon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {part.isStale && (
                <IconWithTooltip tooltipText="Позиция больше недоступна. Цена, срок и количество могут быть неактуальны.">
                    <WarningIcon className="w-5 h-5 text-orange-500 flex-shrink-0" />
                </IconWithTooltip>
            )}
            <span className="font-bold text-gray-800 truncate">{part.brand}</span>
            {showSensitiveData && <a href="#" className="text-blue-600 hover:underline truncate">{part.code}</a>}
            <InfoIcon className="w-4 h-4 text-gray-500 flex-shrink-0" />
          </div>
          <p className="text-sm text-gray-500 truncate">{part.name}</p>
        </div>
      </div>
      
      <div className="flex items-center gap-4 flex-shrink-0 ml-4">
         <div className="flex items-center gap-2 text-gray-500 w-28 justify-start flex-shrink-0">
            <IconWithTooltip tooltipText={part.return == 1 ? 'Возможен возврат' : 'Возврат невозможен'}>
              <ReturnIcon className={`w-5 h-5 ${part.return == 1 ? 'text-green-600' : 'text-red-500'}`} />
            </IconWithTooltip>
            {part.dealer === 1 && (
              <IconWithTooltip tooltipText="Официальный дилер">
                <RibbonIcon className="w-5 h-5 text-blue-600" />
              </IconWithTooltip>
            )}
            {fastDelivery && (
              <IconWithTooltip tooltipText="Быстрая доставка (в течение 24 часов)">
                <FastTruckIcon className="w-5 h-5 text-red-500" />
              </IconWithTooltip>
            )}
            <IconWithTooltip tooltipText={`Статистика отказов: ${part.rejects}%`}>
              <StatsIcon className="w-5 h-5 text-orange-500" />
            </IconWithTooltip>
            {part.rejects > 20 && (
              <IconWithTooltip tooltipText={`Высокий процент отказов: ${part.rejects}%`}>
                <WarningIcon className="w-5 h-5 text-red-500" />
              </IconWithTooltip>
            )}
        </div>
        <div className="text-sm w-44">
          {part.supplier === 'Rossko' && formattedRosskoTime ? (
            <>
              <p className="font-semibold text-gray-800">
                {formattedRosskoTime}
              </p>
              <p className="text-xs text-gray-500">
                Локальный склад Росско
              </p>
            </>
          ) : formattedDeliveryTime ? (
            <p className="font-semibold text-gray-800">
              {`Ожидаемая дата получения: ${formattedDeliveryTime}`}
            </p>
          ) : null}
          {formattedOrderBeforeTime && (
            <p className="text-xs text-gray-500">
              {formattedOrderBeforeTime}
            </p>
          )}
          {part.warehouse_name && (
            <p className="text-xs text-gray-500 truncate" title={part.warehouse_name}>
              Склад: {part.warehouse_name}
            </p>
          )}
        </div>
        {showSensitiveData && (
          <div className="text-sm w-24">
              <div className="text-gray-700 truncate font-medium" title={part.supplier}>{part.supplier}</div>
              {supplierConfig?.minDeliveryAmount && supplierConfig.minDeliveryAmount > 0 && (
                  <div className="text-xs text-red-500 truncate" title={`Мин. заказ: ${formatPrice(supplierConfig.minDeliveryAmount)} ₽`}>
                      от {formatPrice(supplierConfig.minDeliveryAmount)} ₽
                  </div>
              )}
          </div>
        )}
        <div className="text-sm text-gray-800 w-12 text-center">{part.amount}</div>
        <div className="text-sm text-gray-800 w-12 text-center">{part.packing}</div>
        
        <div className={`flex text-sm ${showSensitiveData ? '' : 'justify-end'}`}>
            {showSensitiveData && <div className="w-24 text-right font-semibold text-gray-700 pr-2">{formatPrice(part.price)} ₽</div>}
            <div className="w-24 text-right font-bold text-lg text-green-700">{formatPrice(part.sellingPrice ?? 0)} ₽</div>
        </div>

        <div className="w-44 flex items-center justify-end gap-2">
          <QuantityInput
            value={quantity}
            onChange={handleQuantityChange}
            min={0}
            max={part.amount}
            step={packing}
            disabled={part.isStale}
          />
          {onRemove ? (
             <button onClick={() => onRemove(part.offer_key)} title="Удалить из заказа" className="text-gray-400 hover:text-red-500 p-2">
                 <TrashIcon className="w-5 h-5" />
             </button>
          ) : (
            <div className="w-10 h-10 flex items-center justify-center">
              {itemInCart ? (
                <div
                  className="flex items-center justify-center w-9 h-9 border-2 border-green-500 rounded-full transition-all duration-300"
                  title="В корзине"
                >
                  <CartIcon className="w-5 h-5 text-green-500" />
                </div>
              ) : (
                <div className="w-9 h-9"></div> 
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface PartGroupProps {
  group: PartGroupType;
  supplierConfigs: SupplierConfig[];
  showSensitiveData: boolean;
}

export const PartGroup: React.FC<PartGroupProps> = ({ group, supplierConfigs, showSensitiveData }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-2 overflow-hidden">
      <PartRow part={group.bestOffer} isBestOffer={true} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />
      
      {isExpanded && group.otherOffers.map(offer => (
        <PartRow key={offer.offer_key} part={offer} isBestOffer={false} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />
      ))}
      
      {group.otherOffers.length > 0 && (
        <div className="text-right p-2 bg-gray-50 border-t border-gray-200">
          <button onClick={() => setIsExpanded(!isExpanded)} className="text-blue-600 hover:underline text-sm font-medium">
            {isExpanded ? 'Скрыть' : `Показать все предложения (еще ${group.otherOffers.length})`}
             <ChevronIcon isExpanded={isExpanded} className="w-4 h-4 inline-block ml-1" />
          </button>
        </div>
      )}
    </div>
  );
};

export const PartsListHeader = ({ showSensitiveData }: { showSensitiveData: boolean }) => {
  return (
    <div className="flex items-center justify-between p-3 border-b-2 border-gray-200 bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wider">
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <div className="w-5 flex-shrink-0" /> {/* Spacer for left icons */}
        <div>{`Производитель / ${showSensitiveData ? 'Артикул / ' : ''}Наименование`}</div>
      </div>
      <div className="flex items-center gap-4 flex-shrink-0 ml-4">
        <div className="w-28 flex-shrink-0" /> {/* Spacer for right icons */}
        <div className="w-44">Доставка</div>
        {showSensitiveData && <div className="w-24">Поставщик</div>}
        <div className="w-12 text-center">Кол-во</div>
        <div className="w-12 text-center">Кратность</div>
        <div className={`flex text-sm ${showSensitiveData ? 'w-48' : 'w-24 justify-end'}`}>
            {showSensitiveData && <div className="w-24 text-right pr-2">Закупка</div>}
            <div className="w-24 text-right">Продажа</div>
        </div>
        <div className="w-44 text-center"></div>
      </div>
    </div>
  );
};

interface PartsListComponentProps {
    parts: Part[];
    performanceData: {
        brands: SearchPerformanceMetric[];
        parts: SearchPerformanceMetric[];
    };
    onShowPerformance: () => void;
    supplierConfigs: SupplierConfig[];
    showSensitiveData: boolean;
    onToggleSensitiveData: () => void;
    calculateSellingPrice: (price: number | string) => number;
    searchSettings: SearchSettings;
}


const PartsListComponent: React.FC<PartsListComponentProps> = ({ parts, performanceData, onShowPerformance, supplierConfigs, showSensitiveData, onToggleSensitiveData, calculateSellingPrice, searchSettings }) => {
  const [sortOption, setSortOption] = useState('price-asc');
  const [selectedBrands, setSelectedBrands] = useState<Set<string>>(new Set());
  const [brandSortType, setBrandSortType] = useState<'alpha' | 'price'>('alpha');
  const [showInStockOnly, setShowInStockOnly] = useState(false);
  const [selectedSuppliers, setSelectedSuppliers] = useState<Set<string>>(new Set());
  
  const brandDropdown = useDropdown();
  const sortDropdown = useDropdown();
  const supplierDropdown = useDropdown();

  const availableSuppliers = useMemo(() => supplierConfigs.map(c => c.name), [supplierConfigs]);

  useEffect(() => {
    if (availableSuppliers.length > 0) {
        setSelectedSuppliers(new Set(availableSuppliers));
    }
  }, [availableSuppliers]);

  const sortOptions: { [key: string]: string } = {
    'price-asc': 'Дешевые позиции',
    'price-desc': 'Дорогие позиции',
    'delivery-asc': 'По сроку поставки',
  };
  
  const hasPerformanceData = (performanceData?.brands?.length || 0) > 0 || (performanceData?.parts?.length || 0) > 0;

  const hasPerformanceIssues = useMemo(() => {
    const allMetrics = [...(performanceData?.brands || []), ...(performanceData?.parts || [])];
    if (allMetrics.length === 0) return false;
    return allMetrics.some(metric => metric.status === 'error' || metric.time > 5000);
  }, [performanceData]);

  const partsFilteredBySupplierAndStock = useMemo(() => {
    let result = parts;
    if (selectedSuppliers.size > 0 && selectedSuppliers.size < availableSuppliers.length) {
        result = result.filter(p => selectedSuppliers.has(p.supplier));
    }
    if (showInStockOnly) {
      result = result.filter(p => p.stock > 0);
    }
    return result;
  }, [parts, selectedSuppliers, showInStockOnly, availableSuppliers.length]);


  const availableBrands = useMemo(() => {
    const brandMap = new Map<string, { brand: string; minPrice: number }>();
    partsFilteredBySupplierAndStock.forEach(part => {
        const price = parseFloat(part.price);
        if (!brandMap.has(part.brand) || price < brandMap.get(part.brand)!.minPrice) {
            brandMap.set(part.brand, { brand: part.brand, minPrice: price });
        }
    });

    const sortedBrands = Array.from(brandMap.values());

    if (brandSortType === 'alpha') {
        sortedBrands.sort((a, b) => a.brand.localeCompare(b.brand));
    } else {
        sortedBrands.sort((a, b) => a.minPrice - b.minPrice);
    }
    return sortedBrands;
  }, [partsFilteredBySupplierAndStock, brandSortType]);

  const handleBrandSelection = (brand: string) => {
      setSelectedBrands(prev => {
          const newSet = new Set(prev);
          if (newSet.has(brand)) {
              newSet.delete(brand);
          } else {
              newSet.add(brand);
          }
          return newSet;
      });
  };

  const handleSelectAllBrands = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.checked) {
          setSelectedBrands(new Set(availableBrands.map(b => b.brand)));
      } else {
          setSelectedBrands(new Set());
      }
  };

  const handleSupplierSelection = (supplierName: string) => {
    setSelectedSuppliers(prev => {
        const newSet = new Set(prev);
        if (newSet.has(supplierName)) {
            newSet.delete(supplierName);
        } else {
            newSet.add(supplierName);
        }
        return newSet;
    });
  };

  const handleSelectAllSuppliers = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
        setSelectedSuppliers(new Set(availableSuppliers));
    } else {
        setSelectedSuppliers(new Set());
    }
  };

  const getDeliveryDays = (delivery_time: string | null): number => {
    if (!delivery_time) return Infinity;
    const match = delivery_time.match(/\d+/);
    return match ? parseInt(match[0], 10) : Infinity;
  };
  
  const { originalGroups, crossGroups } = useMemo(() => {
    let filteredParts = partsFilteredBySupplierAndStock;

    if (selectedBrands.size > 0) {
      filteredParts = filteredParts.filter(p => selectedBrands.has(p.brand));
    }

    const partsWithSellingPrice = filteredParts.map(p => ({
        ...p,
        sellingPrice: calculateSellingPrice(p.price)
    }));
    
    if (partsWithSellingPrice.length === 0) return { originalGroups: [], crossGroups: [] };
    
    const partSorter = (a: Part, b: Part) => {
        const [key, direction] = sortOption.split('-');
        let comparison = 0;
        switch (key) {
            case 'price':
                comparison = parseFloat(a.price) - parseFloat(b.price);
                break;
            case 'delivery':
                comparison = getDeliveryDays(a.delivery_time) - getDeliveryDays(b.delivery_time);
                break;
            default:
                return 0;
        }
        return direction === 'desc' ? comparison * -1 : comparison;
    };
    
    const processParts = (partsList: (Part & { sellingPrice: number })[]): PartGroupType[] => {
        const groups = new Map<string, (Part & { sellingPrice: number })[]>();
        partsList.forEach(part => {
            const key = part.product_id;
            if (!groups.has(key)) {
                groups.set(key, []);
            }
            groups.get(key)!.push(part);
        });

        const partGroups = Array.from(groups.values()).map(group => {
            let offersToShow: (Part & { sellingPrice: number })[] = [];
            const offerMap = new Map<string, Part & { sellingPrice: number }>();

            const hasPriceLimit = searchSettings.maxPriceOffers > 0;
            const hasDeliveryLimit = searchSettings.maxDeliveryOffers > 0;
            
            if (!hasPriceLimit && !hasDeliveryLimit) {
                offersToShow = [...group];
            } else {
                if (hasPriceLimit) {
                    const priceSorted = [...group].sort((a,b) => parseFloat(a.price) - parseFloat(b.price));
                    priceSorted.slice(0, searchSettings.maxPriceOffers).forEach(o => offerMap.set(o.offer_key, o));
                }
                if (hasDeliveryLimit) {
                    const deliverySorted = [...group].sort((a,b) => getDeliveryDays(a.delivery_time) - getDeliveryDays(b.delivery_time));
                    deliverySorted.slice(0, searchSettings.maxDeliveryOffers).forEach(o => offerMap.set(o.offer_key, o));
                }
                offersToShow = Array.from(offerMap.values());
            }

            if (offersToShow.length === 0) return null;

            const sortedGroup = offersToShow.sort(partSorter);
            const bestOffer = sortedGroup[0];
            const otherOffers = sortedGroup.slice(1);
            return {
                productId: bestOffer.product_id,
                brand: bestOffer.brand,
                code: bestOffer.code,
                name: bestOffer.name,
                bestOffer,
                otherOffers,
            };
        }).filter((g): g is PartGroupType => g !== null);
        
        return [...partGroups].sort((a, b) => partSorter(a.bestOffer, b.bestOffer));
    };
    
    const originalParts = partsWithSellingPrice.filter(p => !p.cross);
    const crossParts = partsWithSellingPrice.filter(p => p.cross);

    return {
        originalGroups: processParts(originalParts),
        crossGroups: processParts(crossParts),
    };
  }, [partsFilteredBySupplierAndStock, sortOption, selectedBrands, calculateSellingPrice, searchSettings]);

  const partSearchErrors = useMemo(() => {
    return performanceData?.parts?.filter(p => p.status === 'error') || [];
  }, [performanceData]);

  if (parts.length === 0) {
    if (partSearchErrors.length > 0) {
      return (
        <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-4 my-4 rounded-md" role="alert">
          <p className="font-bold">Возникли ошибки при поиске деталей по некоторым поставщикам:</p>
          <ul className="mt-2 list-disc list-inside text-sm">
            {partSearchErrors.map(e => <li key={e.supplier}>{e.error}</li>)}
          </ul>
        </div>
      );
    }
    return <p className="text-center text-gray-500">Нет деталей для отображения. Начните поиск выше.</p>;
  }

  const allBrandsSelected = selectedBrands.size > 0 && selectedBrands.size === availableBrands.length;
  const allSuppliersSelected = selectedSuppliers.size === availableSuppliers.length;

  return (
    <div>
        <div className="flex justify-between items-center mb-4 bg-gray-100 p-2 rounded-md border">
          <div className="flex items-center gap-2">
            {/* Brand Filter Dropdown */}
            <div className="relative" ref={brandDropdown.ref}>
                <button onClick={() => brandDropdown.setIsOpen(!brandDropdown.isOpen)} className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md text-sm">
                    <FilterIcon className="w-4 h-4" />
                    <span>Каталоги</span>
                    <ChevronIcon isExpanded={brandDropdown.isOpen} className="w-4 h-4" />
                </button>
                {brandDropdown.isOpen && (
                    <div className="absolute z-20 mt-2 w-80 bg-white border rounded-md shadow-lg">
                        <div className="p-3 border-b">
                            <div className="flex justify-between items-center mb-2">
                                <span className="font-semibold text-sm">Выберите каталоги:</span>
                                <div>
                                    <button onClick={() => setBrandSortType('alpha')} className={`text-sm ${brandSortType === 'alpha' ? 'text-blue-600 font-bold' : 'text-gray-500'}`}>По алф. ↓</button>
                                    <span className="mx-1 text-gray-300">|</span>
                                    <button onClick={() => setBrandSortType('price')} className={`text-sm ${brandSortType === 'price' ? 'text-blue-600 font-bold' : 'text-gray-500'}`}>По цене</button>
                                </div>
                            </div>
                            <div className="flex items-center">
                                <input type="checkbox" id="all-brands" checked={allBrandsSelected} onChange={handleSelectAllBrands} className="h-4 w-4 text-blue-600 bg-white border-gray-400 rounded focus:ring-blue-500" style={{ colorScheme: 'light' }}/>
                                <label htmlFor="all-brands" className="ml-2 text-sm font-medium">Все каталоги</label>
                            </div>
                        </div>
                        <div className="max-h-60 overflow-y-auto p-3">
                            {availableBrands.map(({ brand, minPrice }) => (
                                <div key={brand} className="flex items-center justify-between mb-2">
                                  <div className="flex items-center">
                                    <input
                                      type="checkbox"
                                      id={`brand-${brand}`}
                                      checked={selectedBrands.has(brand)}
                                      onChange={() => handleBrandSelection(brand)}
                                      className="h-4 w-4 text-blue-600 bg-white border-gray-400 rounded focus:ring-blue-500"
                                      style={{ colorScheme: 'light' }}
                                    />
                                    <label htmlFor={`brand-${brand}`} className="ml-2 text-sm font-medium text-gray-700">{brand}</label>
                                  </div>
                                  <span className="text-sm text-gray-500">от {minPrice.toLocaleString('ru-RU')} р.</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Supplier Filter Dropdown */}
            <div className="relative" ref={supplierDropdown.ref}>
                <button onClick={() => supplierDropdown.setIsOpen(!supplierDropdown.isOpen)} className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md text-sm">
                    <TruckIcon className="w-4 h-4" />
                    <span>Поставщики ({selectedSuppliers.size})</span>
                    <ChevronIcon isExpanded={supplierDropdown.isOpen} className="w-4 h-4" />
                </button>
                {supplierDropdown.isOpen && (
                    <div className="absolute z-20 mt-2 w-64 bg-white border rounded-md shadow-lg">
                        <div className="p-3 border-b">
                            <div className="flex items-center">
                                <input
                                    type="checkbox"
                                    id="all-suppliers"
                                    checked={allSuppliersSelected}
                                    onChange={handleSelectAllSuppliers}
                                    className="h-4 w-4 text-blue-600 bg-white border-gray-400 rounded focus:ring-blue-500"
                                    style={{ colorScheme: 'light' }}
                                />
                                <label htmlFor="all-suppliers" className="ml-2 text-sm font-medium">Все поставщики</label>
                            </div>
                        </div>
                        <div className="max-h-60 overflow-y-auto p-3">
                            {availableSuppliers.map(supplier => (
                                <div key={supplier} className="flex items-center mb-2">
                                    <input
                                        type="checkbox"
                                        id={`supplier-${supplier}`}
                                        checked={selectedSuppliers.has(supplier)}
                                        onChange={() => handleSupplierSelection(supplier)}
                                        className="h-4 w-4 text-blue-600 bg-white border-gray-400 rounded focus:ring-blue-500"
                                        style={{ colorScheme: 'light' }}
                                    />
                                    <label htmlFor={`supplier-${supplier}`} className="ml-2 text-sm font-medium text-gray-700">{supplier}</label>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
            
            <button
              onClick={() => setShowInStockOnly(prev => !prev)}
              className={`flex items-center gap-2 px-4 py-2 border rounded-md text-sm transition-colors ${
                showInStockOnly
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white border-gray-300 hover:bg-gray-50'
              }`}
            >
              <TruckIcon className="w-4 h-4" />
              <span>На складе</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            {/* Sort Dropdown */}
            <div className="relative" ref={sortDropdown.ref}>
                <button onClick={() => sortDropdown.setIsOpen(!sortDropdown.isOpen)} className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md text-sm">
                    <SortIcon className="w-4 h-4" />
                    <span>{sortOptions[sortOption]}</span>
                     <ChevronIcon isExpanded={sortDropdown.isOpen} className="w-4 h-4" />
                </button>
                {sortDropdown.isOpen && (
                    <div className="absolute right-0 z-20 mt-2 w-56 bg-white border rounded-md shadow-lg">
                        <div className="p-2">
                          <p className="text-sm text-gray-500 px-2 py-1">Сортировать по:</p>
                          {Object.entries(sortOptions).map(([key, value]) => (
                               <button
                                  key={key}
                                  onClick={() => { setSortOption(key); sortDropdown.setIsOpen(false); }}
                                  className={`w-full text-left px-4 py-2 text-sm rounded ${sortOption === key ? 'bg-blue-500 text-white' : 'hover:bg-gray-100'}`}
                              >
                                  {value}
                              </button>
                          ))}
                        </div>
                    </div>
                )}
            </div>
            {hasPerformanceData && (
                 <button 
                    onClick={onShowPerformance} 
                    className={`relative flex items-center gap-2 px-4 py-2 border rounded-md text-sm transition-colors ${
                        hasPerformanceIssues 
                        ? 'bg-red-100 border-red-300 text-red-700 hover:bg-red-200 animate-pulse' 
                        : 'bg-white border-gray-300 hover:bg-gray-50'
                    }`} 
                    title="Отчет о производительности поиска"
                >
                    <StatsIcon className={`w-4 h-4 ${hasPerformanceIssues ? 'text-red-700' : ''}`} />
                    <span>Отчет</span>
                </button>
            )}
            <button
                type="button"
                onClick={onToggleSensitiveData}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md text-sm hover:bg-gray-50"
                title={showSensitiveData ? "Скрыть детали для клиента" : "Показать детали"}
            >
                {showSensitiveData ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                <span className="hidden sm:inline">Клиент</span>
            </button>
          </div>
        </div>

        {partSearchErrors.length > 0 && (
          <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-4 mb-4 rounded-md" role="alert">
              <p className="font-bold">Возникли ошибки при поиске деталей по некоторым поставщикам:</p>
              <ul className="mt-2 list-disc list-inside text-sm">
                  {partSearchErrors.map(e => <li key={e.supplier}>{e.error}</li>)}
              </ul>
          </div>
        )}

        <div className="space-y-6 mt-1">
            {originalGroups.length > 0 && (
                <div>
                  <h3 className="text-xl font-semibold mb-3 text-gray-800">Запрошенный артикул</h3>
                  <PartsListHeader showSensitiveData={showSensitiveData} />
                  {originalGroups.map(group => <PartGroup key={group.productId} group={group} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />)}
                </div>
            )}
            {crossGroups.length > 0 && (
                <div>
                  <h3 className="text-xl font-semibold mb-3 text-gray-800">Аналоги</h3>
                  <PartsListHeader showSensitiveData={showSensitiveData} />
                  {crossGroups.map(group => <PartGroup key={group.productId} group={group} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />)}
                </div>
            )}
        </div>
    </div>
  );
};

const SaveClientBasketModal = ({
    isOpen,
    onClose,
    onSave
}: {
    isOpen: boolean;
    onClose: () => void;
    onSave: (clientName: string, clientPhone: string, vin: string, notes: string) => void;
}) => {
    const [clientName, setClientName] = useState('');
    const [clientPhone, setClientPhone] = useState('');
    const [vin, setVin] = useState('');
    const [notes, setNotes] = useState('');

    if (!isOpen) return null;

    const handleSave = () => {
        if (clientName.trim() && vin.trim()) {
            onSave(clientName, clientPhone, vin, notes);
            // Сброс полей после сохранения
            setClientName('');
            setClientPhone('');
            setVin('');
            setNotes('');
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b">
                    <h3 className="text-lg font-semibold">Сохранить корзину для клиента</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <CloseIcon className="w-6 h-6" />
                    </button>
                </div>
                <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="client-name" className="block text-sm font-medium text-gray-700">Имя клиента</label>
                        <input
                            type="text"
                            id="client-name"
                            value={clientName}
                            onChange={e => setClientName(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-md mt-1"
                            placeholder="Иван"
                            required
                        />
                    </div>
                    <div>
                        <label htmlFor="client-phone" className="block text-sm font-medium text-gray-700">Номер телефона</label>
                        <input
                            type="tel"
                            id="client-phone"
                            value={clientPhone}
                            onChange={e => setClientPhone(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-md mt-1"
                            placeholder="+7 (999) 999-99-99"
                        />
                    </div>
                    <div>
                        <label htmlFor="client-vin" className="block text-sm font-medium text-gray-700">VIN-номер</label>
                        <input
                            type="text"
                            id="client-vin"
                            value={vin}
                            onChange={e => setVin(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-md mt-1"
                            placeholder="XTA210930Y1234567"
                            required
                        />
                    </div>
                     <div>
                        <label htmlFor="client-notes" className="block text-sm font-medium text-gray-700">Примечание</label>
                        <textarea
                            id="client-notes"
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            rows={3}
                            className="w-full p-2 border border-gray-300 rounded-md mt-1"
                            placeholder="Например, 'передние тормозные колодки и диски'"
                        />
                    </div>
                </div>
                <div className="px-6 py-4 bg-gray-50 border-t flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-300">
                        Отмена
                    </button>
                    <button onClick={handleSave} className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:bg-blue-300" disabled={!clientName.trim() || !vin.trim()}>
                        Сохранить
                    </button>
                </div>
            </div>
        </div>
    );
};


const OrderPlacementComponent = ({ onBackToSearch, supplierConfigs, showSensitiveData, onToggleSensitiveData, calculateSellingPrice, onSaveClientBasket }: { onBackToSearch: () => void; supplierConfigs: SupplierConfig[], showSensitiveData: boolean, onToggleSensitiveData: () => void, calculateSellingPrice: (price: number | string) => number, onSaveClientBasket: (name: string, phone: string, vin: string, notes: string) => void }) => {
    const { cart, clearCart, removeFromCart } = useCart();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [orderSuccess, setOrderSuccess] = useState<string | null>(null);
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    
    // Autoeuro state
    const [deliveryKey, setDeliveryKey] = useState(DEFAULT_DELIVERY_KEY);
    const [payerKey, setPayerKey] = useState('');
    const [waitAllGoods, setWaitAllGoods] = useState<0 | 1>(0);
    const [comment, setComment] = useState('');
    const [deliveryDate, setDeliveryDate] = useState('');
    const [payers, setPayers] = useState<Payer[]>([]);
    const [isPayersLoading, setIsPayersLoading] = useState(true);
    const [payersError, setPayersError] = useState<string | null>(null);

    // Rossko state
    const [rosskoCheckoutDetails, setRosskoCheckoutDetails] = useState<RosskoCheckoutDetails | null>(null);
    const [isRosskoDetailsLoading, setIsRosskoDetailsLoading] = useState(true);
    const [rosskoPaymentId, setRosskoPaymentId] = useState('');
    const [rosskoRequisiteId, setRosskoRequisiteId] = useState('');
    const [contactName, setContactName] = useState('Тест');
    const [contactPhone, setContactPhone] = useState('89165270101');
    const [rosskoComment, setRosskoComment] = useState('');
    const [deliveryParts, setDeliveryParts] = useState(true);
    
    const getToday_YYYY_MM_DD = () => {
        const today = new Date();
        const y = today.getFullYear();
        const m = String(today.getMonth() + 1).padStart(2, '0');
        const d = String(today.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    const [rosskoDeliveryDate, setRosskoDeliveryDate] = useState(getToday_YYYY_MM_DD());
    const [rosskoDeliveries, setRosskoDeliveries] = useState<RosskoDelivery[]>([]);
    const [selectedRosskoDeliveryId, setSelectedRosskoDeliveryId] = useState<string | null>(null);
    const [isRosskoDeliveriesLoading, setIsRosskoDeliveriesLoading] = useState(false);
    const [rosskoDeliveriesError, setRosskoDeliveriesError] = useState<string | null>(null);

    const paymentOptions = rosskoCheckoutDetails?.PaymentType?.payment;
    const companyOptions = rosskoCheckoutDetails?.CompanyList?.company;

    const calendarDropdown = useDropdown();
    const deliveryDateCalendarDropdown = useDropdown();
    
    const supplierTypeMap = useMemo(() => new Map(supplierConfigs.map(c => [c.name, c.type])), [supplierConfigs]);

    const hasAutoeuroItems = useMemo(() => cart.some(item => supplierTypeMap.get(item.supplier) === 'autoeuro'), [cart, supplierTypeMap]);
    const hasRosskoItems = useMemo(() => cart.some(item => supplierTypeMap.get(item.supplier) === 'rossko'), [cart, supplierTypeMap]);

    useEffect(() => {
        if (hasAutoeuroItems) {
            const fetchPayers = async () => {
                try {
                    setIsPayersLoading(true);
                    setPayersError(null);
                    const fetchedPayers = await getPayers();
                    setPayers(fetchedPayers);
                    if (fetchedPayers.length > 0) {
                        setPayerKey(fetchedPayers[0].payer_key);
                    }
                } catch (err: any) {
                    setPayersError(err.message || 'Не удалось загрузить список плательщиков.');
                } finally {
                    setIsPayersLoading(false);
                }
            };
            fetchPayers();
        }
    }, [hasAutoeuroItems]);

    useEffect(() => {
        if (hasRosskoItems) {
            const fetchRosskoDetails = async () => {
                setIsRosskoDetailsLoading(true);
                try {
                    const rosskoConfig = supplierConfigs.find(c => c.type === 'rossko');
                    if (!rosskoConfig) throw new Error("Поставщик Rossko не настроен");

                    const details = await getRosskoCheckoutDetails(rosskoConfig);
                    setRosskoCheckoutDetails(details);
                    
                    if (details?.PaymentType?.payment) {
                        const paymentTypes = Array.isArray(details.PaymentType.payment) ? details.PaymentType.payment : [details.PaymentType.payment];
                        if (paymentTypes.length > 0) {
                            setRosskoPaymentId(String(paymentTypes[0].id));
                        }
                    }

                    if (details?.CompanyList?.company) {
                        const companies = Array.isArray(details.CompanyList.company) ? details.CompanyList.company : [details.CompanyList.company];
                        if (companies.length > 0) {
                            setRosskoRequisiteId(String(companies[0].id));
                        }
                    }
                } catch (err: any) {
                    setError(prev => (prev ? `${prev}\n` : '') + `Ошибка загрузки данных для Rossko: ${err.message}`);
                } finally {
                    setIsRosskoDetailsLoading(false);
                }
            };
            fetchRosskoDetails();
        }
    }, [hasRosskoItems, supplierConfigs]);

    useEffect(() => {
        if (hasRosskoItems) {
            const fetchRosskoWaves = async () => {
                setIsRosskoDeliveriesLoading(true);
                setRosskoDeliveriesError(null);
                setRosskoDeliveries([]);
                setSelectedRosskoDeliveryId(null);
                try {
                    const rosskoConfig = supplierConfigs.find(c => c.type === 'rossko');
                    if (!rosskoConfig) throw new Error("Поставщик Rossko не настроен");
                    if (!rosskoConfig.addressIds || rosskoConfig.addressIds.length === 0) throw new Error("Адрес доставки для Rossko не указан в настройках");

                    const waves = await getRosskoDeliveryWaves({
                        date: rosskoDeliveryDate,
                        address_id: rosskoConfig.addressIds[0],
                    }, rosskoConfig);
                    
                    setRosskoDeliveries(waves);
                    if (waves.length > 0) {
                        setSelectedRosskoDeliveryId(waves[0].id);
                    }
                } catch (err: any) {
                    setRosskoDeliveriesError(`Ошибка загрузки способов доставки Rossko: ${err.message}`);
                } finally {
                    setIsRosskoDeliveriesLoading(false);
                }
            };
            fetchRosskoWaves();
        }
    }, [hasRosskoItems, supplierConfigs, rosskoDeliveryDate]);

    const groupedCart = useMemo(() => {
        return cart.reduce((acc, item) => {
            (acc[item.supplier] = acc[item.supplier] || []).push(item);
            return acc;
        }, {} as Record<string, CartItem[]>);
    }, [cart]);

    const totalAmount = useMemo(() => {
        return cart.reduce((sum, item) => sum + parseFloat(item.price) * item.quantity, 0);
    }, [cart]);

    const handleOrderSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        setIsLoading(true);
        setError(null);
        setOrderSuccess(null);

        const promises = [];
        const results: { supplier: string; success: boolean; data?: any; error?: string }[] = [];

        if (hasAutoeuroItems) {
            if (!payerKey) {
                setError("Пожалуйста, выберите плательщика для Autoeuro.");
                setIsLoading(false);
                return;
            }
            const autoeuroItems = cart.filter(item => supplierTypeMap.get(item.supplier) === 'autoeuro');
            const items = autoeuroItems.map(item => ({
                offer_key: item.offer_key,
                quantity: item.quantity,
            }));
            promises.push(
                createOrder({ deliveryKey, payerKey, items, waitAllGoods, comment, deliveryDate: deliveryDate || undefined })
                    .then(result => results.push({ supplier: 'Autoeuro', success: true, data: result }))
                    .catch(err => results.push({ supplier: 'Autoeuro', success: false, error: err.message }))
            );
        }

        if (hasRosskoItems) {
            const rosskoConfig = supplierConfigs.find(c => c.type === 'rossko');
            if (!rosskoPaymentId || !rosskoRequisiteId || !contactName || !contactPhone || !selectedRosskoDeliveryId || !rosskoConfig?.addressIds || rosskoConfig.addressIds.length === 0) {
                setError("Пожалуйста, заполните все данные для заказа Rossko, включая способ и адрес доставки в настройках.");
                setIsLoading(false);
                return;
            }
             if (!rosskoConfig) {
                 setError("Поставщик Rossko не настроен");
                 setIsLoading(false);
                 return;
            }
            const rosskoItems = cart.filter(item => supplierTypeMap.get(item.supplier) === 'rossko');
            
            promises.push(
                createRosskoOrder({
                    paymentId: rosskoPaymentId,
                    requisiteId: rosskoRequisiteId,
                    contact: { name: contactName, phone: contactPhone, comment: rosskoComment },
                    deliveryParts,
                    items: rosskoItems,
                    deliveryId: selectedRosskoDeliveryId,
                    addressId: rosskoConfig.addressIds[0],
                }, rosskoConfig)
                    .then(result => results.push({ supplier: 'Rossko', success: true, data: result }))
                    .catch(err => results.push({ supplier: 'Rossko', success: false, error: err.message }))
            );
        }

        await Promise.all(promises);
        setIsLoading(false);
        
        const successfulSuppliers = results.filter(r => r.success).map(r => r.supplier);
        const successMessages = results
            .filter(r => r.success)
            .map(r => {
                if (r.supplier === 'Autoeuro') return `Заказ для Autoeuro №${r.data.order_id} успешно создан!`;
                if (r.supplier === 'Rossko') return `Заказ для Rossko №${r.data.order_ids.join(', ')} успешно создан!`;
                return '';
            });
        
        const errorMessages = results
            .filter(r => !r.success)
            .map(r => `Ошибка при создании заказа для ${r.supplier}: ${r.error}`);

        if (successMessages.length > 0) {
            setOrderSuccess(successMessages.join('\n'));
            // Remove only successfully ordered items from cart
             const successfulOfferKeys = cart
                .filter(item => {
                    const type = supplierTypeMap.get(item.supplier);
                    return (type === 'autoeuro' && successfulSuppliers.includes('Autoeuro')) ||
                           (type === 'rossko' && successfulSuppliers.includes('Rossko'));
                })
                .map(item => item.offer_key);
            successfulOfferKeys.forEach(key => removeFromCart(key));
        }
        
        if (errorMessages.length > 0) {
            setError(errorMessages.join('\n'));
        }
    };
    
    const handleDateChange = (date: string) => {
        setDeliveryDate(date);
        calendarDropdown.setIsOpen(false);
    };

    const formatDateForDisplay = (dateStr: string): string => {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length !== 3) return dateStr;
        const [year, month, day] = parts;
        return `${day}.${month}.${year}`;
    };

    const formatTime = (isoString: string) => new Date(isoString).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

    if (orderSuccess && cart.length === 0) {
        return (
            <div className="text-center p-8 bg-white rounded-lg shadow-md">
                <p className="text-green-600 font-semibold text-lg mb-4 whitespace-pre-wrap">{orderSuccess}</p>
                {error && <p className="text-red-600 mb-4 whitespace-pre-wrap">{error}</p>}
                <button onClick={onBackToSearch} className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700">Вернуться к поиску</button>
            </div>
        );
    }
    
    if (cart.length === 0 && !orderSuccess) {
       return (
            <div className="text-center p-8 bg-white rounded-lg shadow-md">
                <p className="text-gray-600 font-semibold text-lg mb-4">Ваша корзина пуста</p>
                <button onClick={onBackToSearch} className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700">Начать поиск</button>
            </div>
        );
    }

    return (
        <div className="space-y-8">
             <SaveClientBasketModal 
                isOpen={isSaveModalOpen}
                onClose={() => setIsSaveModalOpen(false)}
                onSave={(name, phone, vin, notes) => {
                    onSaveClientBasket(name, phone, vin, notes);
                    setIsSaveModalOpen(false);
                }}
            />
            <div className="flex justify-between items-center">
                <h2 className="text-3xl font-bold text-gray-800">Оформление заказа</h2>
                <div className="flex items-center gap-4">
                    <button
                        type="button"
                        onClick={onToggleSensitiveData}
                        className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md text-sm hover:bg-gray-50"
                        title={showSensitiveData ? "Скрыть детали для клиента" : "Показать детали"}
                    >
                        {showSensitiveData ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                        <span className="hidden sm:inline">Клиентский вид</span>
                    </button>
                    <button onClick={onBackToSearch} className="text-sm text-blue-600 hover:underline flex items-center gap-1">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                        Вернуться к поиску
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                <div className="lg:col-span-2 space-y-6">
                    {Object.entries(groupedCart).map(([supplier, items]) => (
                        <div key={supplier} className="bg-white p-4 sm:p-6 rounded-lg shadow-md">
                            <h3 className="text-xl font-semibold border-b pb-3 text-gray-700">
                                Состав заказа: <span className="font-bold text-blue-600">{supplier}</span>
                            </h3>
                            <div className="mt-4 -mx-4 sm:-mx-6">
                                <PartsListHeader showSensitiveData={showSensitiveData} />
                                {items.map(item => {
                                    const sellingPrice = calculateSellingPrice(item.price);
                                    const partWithPrice = { ...item, sellingPrice };
                                    return (
                                        <PartRow
                                            key={item.offer_key}
                                            part={partWithPrice}
                                            isBestOffer={false}
                                            onRemove={removeFromCart}
                                            supplierConfigs={supplierConfigs}
                                            showSensitiveData={showSensitiveData}
                                        />
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>


                {/* Right Column: Summary & Form */}
                <div className="lg:col-span-1 bg-white p-6 rounded-lg shadow-md h-fit sticky top-24">
                    <h3 className="text-xl font-semibold border-b pb-3 mb-4 text-gray-700">Детали заказа</h3>
                    <form onSubmit={handleOrderSubmit} className="space-y-4">
                        {/* Autoeuro Fields */}
                        {hasAutoeuroItems && (
                            <div className="p-4 border rounded-md space-y-4">
                                <h4 className="font-semibold text-gray-600">Настройки для Autoeuro</h4>
                                <div>
                                    <label htmlFor="delivery_key" className="block text-sm font-medium text-gray-700 mb-1">Способ доставки</label>
                                    <select id="delivery_key" value={deliveryKey} onChange={e => setDeliveryKey(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-blue-500 focus:border-blue-500">
                                        {Object.entries(DELIVERY_OPTIONS).map(([key, name]) => (
                                            <option key={key} value={key}>{name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="payer_key" className="block text-sm font-medium text-gray-700 mb-1">Плательщик</label>
                                    <select id="payer_key" value={payerKey} onChange={e => setPayerKey(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-blue-500 focus:border-blue-500" disabled={isPayersLoading || payers.length === 0}>
                                        {isPayersLoading && <option>Загрузка...</option>}
                                        {!isPayersLoading && payers.length === 0 && <option>Плательщики не найдены</option>}
                                        {payers.map((payer) => ( <option key={payer.payer_key} value={payer.payer_key}>{payer.payer_name}</option> ))}
                                    </select>
                                    {payersError && <p className="text-red-500 text-xs mt-1">{payersError}</p>}
                                </div>
                                <div>
                                    <label htmlFor="delivery_date_button" className="block text-sm font-medium text-gray-700 mb-1">Желаемая дата получения</label>
                                    <div className="relative" ref={calendarDropdown.ref}>
                                        <button type="button" id="delivery_date_button" onClick={() => calendarDropdown.setIsOpen(!calendarDropdown.isOpen)} className="w-full p-2 text-left bg-white border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 flex justify-between items-center">
                                            <span className={deliveryDate ? 'text-gray-900' : 'text-gray-500'}>{deliveryDate ? formatDateForDisplay(deliveryDate) : 'ДД.ММ.ГГГГ'}</span>
                                            <CalendarIcon className="w-5 h-5 text-gray-400" />
                                        </button>
                                        {deliveryDate && ( <button type="button" onClick={() => setDeliveryDate('')} className="absolute inset-y-0 right-8 flex items-center pr-2 text-gray-400 hover:text-gray-600" title="Очистить дату"><CloseIcon className="h-4 w-4" /></button>)}
                                        {calendarDropdown.isOpen && ( <div className="absolute z-10 mt-2 right-0 sm:right-auto sm:left-0"><CalendarComponent value={deliveryDate} onChange={handleDateChange} /></div>)}
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="comment" className="block text-sm font-medium text-gray-700 mb-1">Комментарий (Autoeuro)</label>
                                    <textarea id="comment" value={comment} onChange={e => setComment(e.target.value)} rows={2} className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-blue-500 focus:border-blue-500"></textarea>
                                </div>
                                <div className="flex items-center">
                                    <input id="wait_all_goods" type="checkbox" checked={waitAllGoods === 1} onChange={e => setWaitAllGoods(e.target.checked ? 1 : 0)} className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500" />
                                    <label htmlFor="wait_all_goods" className="ml-2 block text-sm text-gray-900">Доставить весь заказ Autoeuro сразу</label>
                                </div>
                            </div>
                        )}

                        {/* Rossko Fields */}
                        {hasRosskoItems && (
                            <div className="p-4 border rounded-md space-y-4">
                                <h4 className="font-semibold text-gray-600">Настройки для Rossko</h4>
                                {isRosskoDetailsLoading ? <Spinner/> :
                                <>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Способ и дата доставки</label>
                                    <div className="relative" ref={deliveryDateCalendarDropdown.ref}>
                                        <button type="button" onClick={() => deliveryDateCalendarDropdown.setIsOpen(!deliveryDateCalendarDropdown.isOpen)} className="w-full p-2 text-left bg-white border border-gray-300 rounded-md flex justify-between items-center">
                                            <span>{formatDateForDisplay(rosskoDeliveryDate)}</span>
                                            <CalendarIcon className="w-5 h-5 text-gray-400" />
                                        </button>
                                        {deliveryDateCalendarDropdown.isOpen && (
                                            <div className="absolute z-10 mt-2 right-0">
                                                <CalendarComponent value={rosskoDeliveryDate} onChange={(date) => { setRosskoDeliveryDate(date); deliveryDateCalendarDropdown.setIsOpen(false); }} />
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {isRosskoDeliveriesLoading && <div className="flex justify-center"><Spinner /></div>}
                                {rosskoDeliveriesError && <p className="text-red-500 text-sm">{rosskoDeliveriesError}</p>}
                                {!isRosskoDeliveriesLoading && !rosskoDeliveriesError && rosskoDeliveries.length === 0 && (
                                    <p className="text-gray-500 text-sm">Нет доступных способов доставки на выбранную дату.</p>
                                )}
                                <div className="space-y-3 max-h-48 overflow-y-auto pr-2">
                                    {rosskoDeliveries.map(delivery => (
                                        <div key={delivery.id} className={`p-3 border rounded-md cursor-pointer ${selectedRosskoDeliveryId === delivery.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-400'}`} onClick={() => setSelectedRosskoDeliveryId(delivery.id)}>
                                            <div className="flex items-start">
                                                <input
                                                    type="radio"
                                                    id={`delivery-${delivery.id}`}
                                                    name="rossko_delivery"
                                                    value={delivery.id}
                                                    checked={selectedRosskoDeliveryId === delivery.id}
                                                    onChange={() => setSelectedRosskoDeliveryId(delivery.id)}
                                                    className="h-4 w-4 text-blue-600 mt-1 border-gray-300 focus:ring-blue-500"
                                                />
                                                <div className="ml-3 text-sm flex-1">
                                                    <label htmlFor={`delivery-${delivery.id}`} className="font-medium text-gray-800 cursor-pointer">{delivery.name}</label>
                                                    {delivery.waves.map((wave, index) => (
                                                        <p key={index} className="text-gray-500">
                                                            Доставка: {formatTime(wave.deliveryStart)} - {formatTime(wave.deliveryEnd)}. Заказ до: {formatTime(wave.timeLimit)}
                                                        </p>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div>
                                    <label htmlFor="contact_name" className="block text-sm font-medium text-gray-700 mb-1">Контактное лицо</label>
                                    <input id="contact_name" type="text" value={contactName} onChange={e => setContactName(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-blue-500 focus:border-blue-500" required />
                                </div>
                                <div>
                                    <label htmlFor="contact_phone" className="block text-sm font-medium text-gray-700 mb-1">Контактный телефон</label>
                                    <input id="contact_phone" type="tel" value={contactPhone} onChange={e => setContactPhone(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-blue-500 focus:border-blue-500" required />
                                </div>
                                <div>
                                    <label htmlFor="rossko_payment" className="block text-sm font-medium text-gray-700 mb-1">Способ оплаты</label>
                                    <select id="rossko_payment" value={rosskoPaymentId} onChange={e => setRosskoPaymentId(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-blue-500 focus:border-blue-500">
                                        {((paymentOptions && (Array.isArray(paymentOptions) ? paymentOptions : [paymentOptions])) || []).map((p: any) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="rossko_requisite" className="block text-sm font-medium text-gray-700 mb-1">Реквизиты</label>
                                    <select id="rossko_requisite" value={rosskoRequisiteId} onChange={e => setRosskoRequisiteId(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-blue-500 focus:border-blue-500">
                                       {((companyOptions && (Array.isArray(companyOptions) ? companyOptions : [companyOptions])) || []).map((c: any) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                                    </select>
                                </div>
                                 <div>
                                    <label htmlFor="rossko_comment" className="block text-sm font-medium text-gray-700 mb-1">Комментарий (Rossko)</label>
                                    <textarea id="rossko_comment" value={rosskoComment} onChange={e => setRosskoComment(e.target.value)} rows={2} className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-blue-500 focus:border-blue-500"></textarea>
                                </div>
                                <div className="flex items-center">
                                    <input id="delivery_parts" type="checkbox" checked={deliveryParts} onChange={e => setDeliveryParts(e.target.checked)} className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500" />
                                    <label htmlFor="delivery_parts" className="ml-2 block text-sm text-gray-900">Доставлять по частям (Rossko)</label>
                                </div>
                                </>
                                }
                            </div>
                        )}
                        
                        <div className="pt-4 border-t mt-4">
                            <div className="flex justify-between items-center text-lg font-bold text-gray-800 mb-4">
                                <span>Итого:</span>
                                <span>{formatPrice(totalAmount)} ₽</span>
                            </div>
                            {error && <p className="text-red-500 text-sm mb-3 text-center whitespace-pre-wrap">{error}</p>}
                            {orderSuccess && !error && <p className="text-green-600 text-sm mb-3 text-center whitespace-pre-wrap">{orderSuccess}</p>}
                             <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => setIsSaveModalOpen(true)}
                                    className="w-full bg-blue-600 text-white px-6 py-3 rounded-md hover:bg-blue-700 flex items-center justify-center gap-2 text-lg font-semibold"
                                >
                                    <UsersIcon className="w-5 h-5" />
                                    <span>Сохранить</span>
                                </button>
                                <button type="submit" disabled={isLoading} className="w-full bg-green-600 text-white px-6 py-3 rounded-md hover:bg-green-700 disabled:bg-green-300 flex items-center justify-center gap-2 text-lg font-semibold">
                                    {isLoading ? <Spinner className="w-6 h-6" /> : 'Оформить заказ'}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

const getStatusClasses = (status: string): string => {
    const lowerStatus = status.toLowerCase();
    
    if (lowerStatus.includes('отказан') || lowerStatus.includes('отменен') || lowerStatus.includes('отменён')) {
        // "Отменен" / "Отказан" - красный
        return 'bg-red-100 text-red-800';
    }
    if (lowerStatus.includes('комплектуется') || lowerStatus.includes('резерв')) {
        // "Комплектуется" / "Резерв" - оранжевый
        return 'bg-orange-100 text-orange-800';
    }
    if (lowerStatus.includes('доставлен') || lowerStatus.includes('выполнен') || lowerStatus.includes('completed')) {
        // "Доставлен" / "Выполнен" - голубой
        return 'bg-blue-100 text-blue-800';
    }
    // Любой другой активный статус - зеленый
    return 'bg-green-100 text-green-800';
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
                <h2 className="text-3xl font-bold text-gray-800">Ваши заказы</h2>
                <div className="w-full max-w-sm">
                    <label htmlFor="order-payer-select" className="block text-sm font-medium text-gray-700 mb-1">
                        Плательщик (для Autoeuro)
                    </label>
                    <select
                        id="order-payer-select"
                        value={selectedPayerKey}
                        onChange={e => setSelectedPayerKey(e.target.value)}
                        disabled={isPayersLoading || payers.length === 0}
                        className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-blue-500 focus:border-blue-500"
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
            {error && <p className="text-red-600 text-center">{error}</p>}
            {!isLoading && !error && orders.length === 0 && (
                 <p className="text-center text-gray-600">Заказы не найдены.</p>
            )}
            
            {!isLoading && !error && orders.length > 0 && (
                <div className="space-y-4">
                    {orders.map(order => (
                        <div key={order.order_id} className="bg-white border rounded-lg shadow-sm overflow-hidden">
                            <button onClick={() => toggleOrderDetails(order.order_id)} className="w-full flex justify-between items-center p-4 hover:bg-gray-50 transition-colors">
                                <div className="flex-1 text-left">
                                    <span className="font-semibold text-gray-800">Заказ №{order.order_id}</span>
                                     <span className="text-sm text-gray-500 ml-2">({order.supplier})</span>
                                    <span className="text-sm text-gray-500 ml-4 hidden sm:inline">Дата: {new Date(order.order_date).toLocaleDateString()}</span>
                                </div>
                                <div className="flex items-center gap-4">
                                <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStatusClasses(order.status)}`}>{order.status}</span>
                                <ChevronIcon isExpanded={expandedOrderId === order.order_id} className="w-5 h-5 text-gray-500" />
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
    if (error) return <p className="p-4 text-red-500">{error}</p>;

    return (
        <div className="p-4 border-t bg-gray-50">
            <h4 className="font-semibold mb-2 text-gray-700">Позиции заказа:</h4>
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                    <thead className="text-left text-gray-500 font-medium">
                        <tr>
                            <th className="py-2 px-2">Наименование</th>
                            <th className="py-2 px-2">Бренд</th>
                            <th className="py-2 px-2">Артикул</th>
                            <th className="py-2 px-2 text-center">Кол-во</th>
                            <th className="py-2 px-2 text-right">Цена</th>
                            <th className="py-2 px-2">Статус</th>
                        </tr>
                    </thead>
                    <tbody className="text-gray-800 divide-y">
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

const FavoritesComponent = ({ showSensitiveData, onToggleSensitiveData, calculateSellingPrice }: { showSensitiveData: boolean, onToggleSensitiveData: () => void, calculateSellingPrice: (price: number | string) => number }) => {
  const { favorites } = useFavorites();
  const supplierConfigs = useMemo(() => getSupplierConfigs(), []);
  
  const favoriteGroups = useMemo(() => {
    const favoritesWithPrice = favorites.map(p => ({
        ...p,
        sellingPrice: calculateSellingPrice(p.price)
    }));

    const groups = new Map<string, (Part & {sellingPrice: number})[]>();
    favoritesWithPrice.forEach(part => {
        const key = part.product_id;
        if (!groups.has(key)) {
            groups.set(key, []);
        }
        groups.get(key)!.push(part);
    });

    return Array.from(groups.values()).map(group => {
        const sortedGroup = group.sort((a,b) => parseFloat(a.price) - parseFloat(b.price));
        const bestOffer = sortedGroup[0];
        const otherOffers = sortedGroup.slice(1);
        return {
            productId: bestOffer.product_id,
            brand: bestOffer.brand,
            code: bestOffer.code,
            name: bestOffer.name,
            bestOffer,
            otherOffers,
        };
    });
  }, [favorites, calculateSellingPrice]);

  if (favorites.length === 0) {
    return (
      <div className="text-center p-8 bg-white rounded-lg shadow-md">
        <p className="text-gray-600 font-semibold text-lg">У вас нет избранных товаров</p>
        <p className="text-gray-500 mt-2">Вы можете добавить товары в избранное со страницы поиска.</p>
      </div>
    );
  }

  return (
    <div>
        <div className="flex justify-between items-center mb-6">
            <h2 className="text-3xl font-bold text-gray-800">Избранное</h2>
            <button
                type="button"
                onClick={onToggleSensitiveData}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md text-sm hover:bg-gray-50"
                title={showSensitiveData ? "Скрыть детали для клиента" : "Показать детали"}
            >
                {showSensitiveData ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                <span className="hidden sm:inline">Клиентский вид</span>
            </button>
        </div>
      <PartsListHeader showSensitiveData={showSensitiveData} />
      <div className="space-y-2">
        {favoriteGroups.map(group => (
            <PartGroup key={group.productId} group={group} supplierConfigs={supplierConfigs} showSensitiveData={showSensitiveData} />
        ))}
      </div>
    </div>
  );
};

const EmployeesComponent = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        if (password !== confirmPassword) {
            setError('Пароли не совпадают.');
            return;
        }
        setIsLoading(true);
        setError(null);
        setSuccess(null);
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;
            
            const userDocRef = doc(db, 'users', user.uid);
            const newUserProfile: UserProfile = {
                uid: user.uid,
                email: user.email!,
                role: 'employee',
                createdAt: serverTimestamp(),
            };
            await setDoc(userDocRef, newUserProfile);

            setSuccess(`Сотрудник ${email} успешно зарегистрирован.`);
            setEmail('');
            setPassword('');
            setConfirmPassword('');
        } catch (err: any) {
            if (err.code === 'auth/email-already-in-use') {
                setError('Этот email уже используется.');
            } else if (err.code === 'auth/weak-password') {
                setError('Пароль слишком слабый. Используйте не менее 6 символов.');
            } else {
                setError('Ошибка регистрации. Попробуйте снова.');
            }
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    return (
      <div>
        <h2 className="text-3xl font-bold text-gray-800 mb-6">Управление сотрудниками</h2>
        <div className="bg-white p-6 rounded-lg shadow-md border max-w-lg mx-auto">
          <h3 className="text-xl font-semibold text-gray-700 mb-4">Добавить нового сотрудника</h3>
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-gray-700">Email</label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-gray-700">Пароль</label>
              <input
                id="reg-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="reg-confirm-password" className="block text-sm font-medium text-gray-700">Подтвердите пароль</label>
              <input
                id="reg-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            {error && <p className="text-sm text-red-600 text-center">{error}</p>}
            {success && <p className="text-sm text-green-600 text-center">{success}</p>}
            <div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-blue-400"
              >
                {isLoading ? <Spinner className="w-5 h-5" /> : 'Зарегистрировать'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
};

const ProfileComponent = () => {
    const { user, userProfile } = useAuth();
    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmNewPassword, setConfirmNewPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) {
            setError('Вы не авторизованы.');
            return;
        }
        if (newPassword !== confirmNewPassword) {
            setError('Новые пароли не совпадают.');
            return;
        }
        if (newPassword.length < 6) {
            setError('Новый пароль должен быть не менее 6 символов.');
            return;
        }

        setIsLoading(true);
        setError(null);
        setSuccess(null);

        try {
            await signInWithEmailAndPassword(auth, user.email!, oldPassword);
            await updatePassword(user, newPassword);
            setSuccess('Пароль успешно изменен.');
            setOldPassword('');
            setNewPassword('');
            setConfirmNewPassword('');
        } catch (err: any) {
            if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
                setError('Неверный старый пароль.');
            } else {
                setError('Произошла ошибка при смене пароля.');
                console.error(err);
            }
        } finally {
            setIsLoading(false);
        }
    };

    if (!userProfile) {
        return <div className="p-8 flex justify-center"><Spinner className="w-10 h-10" /></div>;
    }

    return (
        <div>
            <h2 className="text-3xl font-bold text-gray-800 mb-6">Мой профиль</h2>
            <div className="bg-white p-6 rounded-lg shadow-md border max-w-lg mx-auto">
                <div className="space-y-4">
                    <div>
                        <h4 className="text-sm font-medium text-gray-500">Email</h4>
                        <p className="text-gray-800">{userProfile.email}</p>
                    </div>
                     <div>
                        <h4 className="text-sm font-medium text-gray-500">Роль</h4>
                        <p className="text-gray-800 capitalize">{userProfile.role}</p>
                    </div>
                     <div>
                        <h4 className="text-sm font-medium text-gray-500">Дата регистрации</h4>
                        <p className="text-gray-800">{userProfile.createdAt?.toDate().toLocaleDateString('ru-RU')}</p>
                    </div>
                </div>

                <div className="border-t my-6"></div>

                <h3 className="text-xl font-semibold text-gray-700 mb-4">Смена пароля</h3>
                <form onSubmit={handleChangePassword} className="space-y-4">
                     <div>
                        <label htmlFor="old-password" className="block text-sm font-medium text-gray-700">Старый пароль</label>
                        <input
                            id="old-password"
                            type="password"
                            value={oldPassword}
                            onChange={(e) => setOldPassword(e.target.value)}
                            required
                            className="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm"
                        />
                    </div>
                    <div>
                        <label htmlFor="new-password" className="block text-sm font-medium text-gray-700">Новый пароль</label>
                        <input
                            id="new-password"
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            required
                            className="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm"
                        />
                    </div>
                    <div>
                        <label htmlFor="confirm-new-password" className="block text-sm font-medium text-gray-700">Подтвердите новый пароль</label>
                        <input
                            id="confirm-new-password"
                            type="password"
                            value={confirmNewPassword}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            required
                            className="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm"
                        />
                    </div>
                    {error && <p className="text-sm text-red-600 text-center">{error}</p>}
                    {success && <p className="text-sm text-green-600 text-center">{success}</p>}
                    <div>
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full flex justify-center py-2 px-4 border rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400"
                        >
                            {isLoading ? <Spinner className="w-5 h-5" /> : 'Сменить пароль'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};


const AppContent = () => {
  const { user, userProfile, loading } = useAuth();
  
  const savedView = sessionStorage.getItem('lastView') as View | null;
  const [view, setView] = useState<View>(savedView || 'search');

  const [parts, setParts] = useState<Part[]>([]);
  const [brandPerformance, setBrandPerformance] = useState<SearchPerformanceMetric[]>([]);
  const [partPerformance, setPartPerformance] = useState<SearchPerformanceMetric[]>([]);
  const [isPerformanceModalOpen, setIsPerformanceModalOpen] = useState(false);
  const { loadCart, cart } = useCart();
  
  const [clientBaskets, setClientBaskets] = useState<ClientBasket[]>([]);
  const [isBasketsLoading, setIsBasketsLoading] = useState(true);
  const [basketsError, setBasketsError] = useState<string|null>(null);
  
  const [markupRules, setMarkupRules] = useState<MarkupRule[]>(getMarkupRules());
  const [roundingOption, setRoundingOption] = useState<RoundingOption>(getRoundingOption());
  const [searchSettings, setSearchSettings] = useState<SearchSettings>(getSearchSettings());
  const [showSensitiveData, setShowSensitiveData] = useState(true);

  const supplierConfigsRef = useRef(getSupplierConfigs());

  useEffect(() => {
    sessionStorage.setItem('lastView', view);
    if (view !== 'search' && view !== 'cart') {
      setParts([]);
    }
  }, [view]);

  useEffect(() => {
      const fetchBaskets = async () => {
          if (!user) {
             setIsBasketsLoading(false);
             setClientBaskets([]);
             return;
          }
          setIsBasketsLoading(true);
          setBasketsError(null);
          try {
              const q = query(collection(db, "clientBaskets"), orderBy("createdAt", "desc"));
              const querySnapshot = await getDocs(q);
              const basketsData = querySnapshot.docs.map(doc => {
                  const data = doc.data();
                  return {
                      id: doc.id,
                      ...data,
                      createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : data.createdAt,
                  } as ClientBasket;
              });
              setClientBaskets(basketsData);
          } catch (error: any) {
              console.error("Error fetching client baskets:", error);
              setBasketsError(error.message || "Не удалось загрузить корзины клиентов.");
          } finally {
              setIsBasketsLoading(false);
          }
      };
      fetchBaskets();
  }, [user]);

  const handleSearchResults = ({ parts: foundParts, performance: perfData }: { parts: Part[], performance: SearchPerformanceMetric[] }) => {
    setParts(foundParts);
    setPartPerformance(perfData);
    if(foundParts.length > 0) {
      setView('search');
    }
  };
  
  const calculateSellingPrice = useCallback((price: number | string): number => {
    const numericPrice = typeof price === 'string' ? parseFloat(price) : price;
    if (isNaN(numericPrice)) return 0;

    const rule = markupRules.find(r => numericPrice >= r.from && numericPrice <= r.to);
    const markupPercentage = rule ? rule.percentage : 0;
    const sellingPrice = numericPrice * (1 + markupPercentage / 100);

    switch (roundingOption) {
      case 'ruble':
        return Math.round(sellingPrice);
      case 'ten_rubles':
        return Math.round(sellingPrice / 10) * 10;
      case 'hundred_rubles':
        return Math.round(sellingPrice / 100) * 100;
      case 'none':
      default:
        return sellingPrice;
    }
  }, [markupRules, roundingOption]);

  const handleSaveClientBasket = async (clientName: string, clientPhone: string, vin: string, notes: string) => {
    if (!user) {
        alert("Необходимо войти в систему, чтобы сохранять корзины.");
        return;
    }
    if (cart.length === 0) {
      alert("Корзина пуста. Нечего сохранять.");
      return;
    }
    try {
      const docRef = await addDoc(collection(db, "clientBaskets"), {
        clientName,
        clientPhone,
        vin,
        notes,
        items: cart,
        createdAt: serverTimestamp(),
        createdByUid: user.uid,
        createdByEmail: user.email,
      });
      const newBasket: ClientBasket = {
          id: docRef.id,
          clientName,
          clientPhone,
          vin,
          notes,
          items: cart,
          createdAt: new Date().toISOString(),
          createdByUid: user.uid,
          createdByEmail: user.email,
      };
      setClientBaskets(prev => [newBasket, ...prev]);
      alert("Корзина клиента успешно сохранена!");
    } catch (e: any) {
      console.error("Error adding document: ", e);
      alert(`Ошибка при сохранении корзины: ${e.message}`);
    }
  };

  const handleDeleteClientBasket = async (id: string) => {
      if (window.confirm("Вы уверены, что хотите удалить эту корзину?")) {
          try {
              await deleteDoc(doc(db, "clientBaskets", id));
              setClientBaskets(prev => prev.filter(b => b.id !== id));
          } catch (e: any) {
              console.error("Error deleting document: ", e);
              alert(`Ошибка при удалении корзины: ${e.message}`);
          }
      }
  };
  
  const handleUpdateClientBasket = async (updatedBasket: ClientBasket) => {
       try {
            const basketRef = doc(db, "clientBaskets", updatedBasket.id);
            await updateDoc(basketRef, {
                items: updatedBasket.items,
                lastRefreshed: updatedBasket.lastRefreshed,
            });

            setClientBaskets(prev => prev.map(b => b.id === updatedBasket.id ? updatedBasket : b));
        } catch (e: any) {
            console.error("Error updating document: ", e);
            alert(`Ошибка при обновлении корзины: ${e.message}`);
        }
  };

  const handleLoadClientBasket = (basket: ClientBasket) => {
      if (window.confirm("Загрузить эту корзину? Текущее содержимое корзины будет заменено.")) {
          const activeItems = basket.items.filter(item => !item.isStale);
          if (activeItems.length < basket.items.length) {
              alert("Некоторые позиции в этой корзине устарели и не будут добавлены.");
          }
          if (activeItems.length > 0) {
            loadCart(activeItems);
            setView('cart');
          } else {
             alert("В этой корзине нет доступных для заказа позиций.");
          }
      }
  };
  
  const handleSettingsChange = (newSettings: SearchSettings) => {
      setSearchSettings(newSettings);
      localStorage.setItem('searchSettings', JSON.stringify(newSettings));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Spinner className="w-12 h-12" />
      </div>
    );
  }

  if (!user) {
    return <LoginComponent />;
  }

  const renderView = () => {
    switch (view) {
      case 'search':
        return (
          <>
            <SearchComponent 
              onSearchResults={handleSearchResults} 
              onBrandSearchPerformance={setBrandPerformance}
              onSettingsChange={handleSettingsChange}
            />
            {parts.length > 0 && 
              <PartsListComponent 
                parts={parts} 
                performanceData={{ brands: brandPerformance, parts: partPerformance }}
                onShowPerformance={() => setIsPerformanceModalOpen(true)}
                supplierConfigs={supplierConfigsRef.current}
                showSensitiveData={showSensitiveData}
                onToggleSensitiveData={() => setShowSensitiveData(p => !p)}
                calculateSellingPrice={calculateSellingPrice}
                searchSettings={searchSettings}
              />
            }
          </>
        );
      case 'orders':
        return <OrdersComponent />;
      case 'cart':
        return <OrderPlacementComponent 
                  onBackToSearch={() => setView('search')} 
                  supplierConfigs={supplierConfigsRef.current}
                  showSensitiveData={showSensitiveData}
                  onToggleSensitiveData={() => setShowSensitiveData(p => !p)}
                  calculateSellingPrice={calculateSellingPrice}
                  onSaveClientBasket={handleSaveClientBasket}
                />;
      case 'favorites':
        return <FavoritesComponent 
                  showSensitiveData={showSensitiveData}
                  onToggleSensitiveData={() => setShowSensitiveData(p => !p)}
                  calculateSellingPrice={calculateSellingPrice}
                />;
      case 'finances':
        return <BalanceComponent />;
      case 'settings':
        return <SettingsComponent />;
      case 'delivery-board':
        return <DeliveryBoardComponent onNavigate={setView} />;
      case 'client-baskets':
        return <ClientBasketsComponent 
                  baskets={clientBaskets} 
                  onDelete={handleDeleteClientBasket}
                  onUpdate={handleUpdateClientBasket}
                  onLoad={handleLoadClientBasket}
                  onNavigate={setView}
                  supplierConfigs={supplierConfigsRef.current}
                  calculateSellingPrice={calculateSellingPrice}
                  isLoading={isBasketsLoading}
                  error={basketsError}
                />;
      case 'employees':
        return userProfile?.role === 'admin' ? <EmployeesComponent /> : <p>Доступ запрещен.</p>;
      case 'profile':
        return <ProfileComponent />;
      default:
        return <div>Вид не найден</div>;
    }
  };

  return (
    <>
      <NavigationBar onNavigate={setView} currentView={view} user={user} userProfile={userProfile} />
      <main className="container mx-auto p-4 mb-12">
        {renderView()}
      </main>
      {isPerformanceModalOpen && (
        <PerformanceReportModal
          onClose={() => setIsPerformanceModalOpen(false)}
          performanceData={{ brands: brandPerformance, parts: partPerformance }}
        />
      )}
      <ErrorConsole />
    </>
  );
};

const App = () => (
  <AuthProvider>
    <StatusesProvider>
      <FavoritesProvider>
        <CartProvider>
          <AppContent />
        </CartProvider>
      </FavoritesProvider>
    </StatusesProvider>
  </AuthProvider>
);

export default App;
