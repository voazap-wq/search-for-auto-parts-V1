
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getMarkupRules, getRoundingOption, getSearchSettings } from './services/apiService';
import type { Part, SearchPerformanceMetric, MarkupRule, RoundingOption, SearchSettings, ClientBasket, View, UserProfile } from './types';
import { Timestamp, addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CartProvider, useCart } from './contexts/CartContext';
import { FavoritesProvider } from './contexts/FavoritesContext';
import { StatusesProvider } from './contexts/StatusesContext';

import LoginComponent from './components/LoginComponent';
import NavigationBar from './components/NavigationBar';
import SearchComponent from './components/SearchComponent';
import PartsListComponent from './components/PartsListComponent';
import PerformanceReportModal from './components/PerformanceReportModal';
import OrderPlacementComponent from './components/OrderPlacementComponent';
import OrdersComponent from './components/OrdersComponent';
import FavoritesComponent from './components/FavoritesComponent';
import BalanceComponent from './components/BalanceComponent';
import SettingsComponent from './components/SettingsComponent';
import DeliveryBoardComponent from './components/DeliveryBoardComponent';
import ClientBasketsComponent from './components/ClientBasketsComponent';
import EmployeesComponent from './components/EmployeesComponent';
import ProfileComponent from './components/ProfileComponent';
import ErrorConsole from './components/ErrorConsole';
import { Spinner } from './components/icons';
import { getSupplierConfigs } from './services/apiService';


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
  <ThemeProvider>
    <AuthProvider>
      <StatusesProvider>
        <FavoritesProvider>
          <CartProvider>
            <AppContent />
          </CartProvider>
        </FavoritesProvider>
      </StatusesProvider>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
