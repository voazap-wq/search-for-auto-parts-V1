
import React from 'react';
import type { User } from 'firebase/auth';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import type { View, UserProfile } from '../types';
import { useCart } from '../contexts/CartContext';
import { useTheme } from '../contexts/ThemeContext';
import { SearchIcon, CartIcon, HistoryIcon, BoxHeartIcon, WalletIcon, SettingsIcon, UsersIcon, TruckIcon, LogoutIcon, UserCircleIcon, MoonIcon, SunIcon } from './icons';

const NavigationBar = ({ onNavigate, currentView, user, userProfile }: { onNavigate: (view: View) => void; currentView: View; user: User | null; userProfile: UserProfile | null }) => {
    const { cartCount } = useCart();
    const { theme, toggleTheme } = useTheme();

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
            : 'text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
    }`;

    return (
        <nav className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-lg shadow-sm mb-6 sticky top-0 z-30 border-b dark:border-gray-700">
            <div className="container mx-auto px-4">
                <div className="flex justify-between items-center h-16">
                    <div className="flex items-center space-x-2">
                         <button onClick={() => onNavigate('search')} className="text-xl font-bold text-gray-800 dark:text-gray-200 tracking-tight">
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
                                <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center border-2 border-white dark:border-gray-800">
                                    {cartCount}
                                </span>
                            )}
                        </button>
                        <div className="h-6 border-l border-gray-200 dark:border-gray-600 mx-1"></div>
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
                        <button onClick={toggleTheme} className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700" title={theme === 'light' ? 'Переключить на темную тему' : 'Переключить на светлую тему'}>
                            {theme === 'light' ? <MoonIcon className="w-5 h-5" /> : <SunIcon className="w-5 h-5" />}
                        </button>
                        {user && (
                            <div className="flex items-center pl-2 gap-2" title={`Вы вошли как ${user.email}`}>
                                <div className="hidden md:flex flex-col text-right">
                                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate">{user.email}</span>
                                </div>
                                <button onClick={() => onNavigate('profile')} className={linkClasses('profile')} title="Мой профиль">
                                    <UserCircleIcon className="w-6 h-6"/>
                                </button>
                            </div>
                        )}
                        <button onClick={handleLogout} className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700" title="Выйти">
                            <LogoutIcon className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </div>
        </nav>
    );
};

export default NavigationBar;
