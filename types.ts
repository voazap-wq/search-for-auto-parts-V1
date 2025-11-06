
export interface ApiResponse<T> {
  META: {
    result: 'OK' | 'ERROR';
  };
  ERROR?: {
    description?: string;
    error?: string;
  };
  DATA: T;
}

export interface Brand {
  brand: string;
  code: string;
  name: string;
}

export interface Part {
  offer_key: string;
  stock: number;
  cross: number | null;
  brand: string;
  code: string;
  name: string;
  packing: string;
  price: string;
  currency: string;
  amount: number;
  unit: string;
  return: number;
  order_before: string | null;
  delivery_time: string | null;
  delivery_time_start?: string | null;
  delivery_time_max: string | null;
  rejects: number;
  dealer: number;
  warehouse_name: string;
  warehouse_key: string;
  product_id: string;
  ttl: number;
  supplier: string;
  // FIX: Add optional isStale property to allow marking parts that are no longer available.
  isStale?: boolean;
}

export interface CartItem extends Part {
  quantity: number;
}

export interface ClientBasket {
  id: string;
  clientName: string;
  clientPhone?: string;
  vin: string;
  notes?: string;
  createdAt: any; // Can be ISO string or Firestore Timestamp
  items: Part[];
  lastRefreshed?: string;
  createdByUid?: string; // ID of the user who created the basket
  createdByEmail?: string; // Email of the user who created the basket
}

export interface Order {
  order_id: string;
  order_date: string;
  status: string;
  order_sum?: number;
  supplier: string;
}

export interface OrderItem {
  brand: string;
  code: string;
  name: string;
  price: string;
  quantity: number;
  status: string;
  status_id: number;
}

export interface Status {
  status_id: number;
  name: string;
  description: string;
}

export interface Balance {
  active: 0 | 1;
  balance: number;
  credit: number;
  ordered: number;
  reserved: number;
  limit: number;
  pay_tomorrow: number;
}

export interface Payer {
  payer_key: string;
  payer_name: string;
}

export interface RosskoDeliveryAddress {
    id: string;
    name?: string;
    address?: string;
    city?: string;
    street?: string;
    house?: string;
    office?: string;
}

export interface RosskoDeliveryType {
    id: string;
    name: string;
    address_list?: {
        address: RosskoDeliveryAddress | RosskoDeliveryAddress[];
    };
    address?: RosskoDeliveryAddress | RosskoDeliveryAddress[];
}

export interface RosskoCheckoutDetails {
    DeliveryAddress?: {
        address: RosskoDeliveryAddress | RosskoDeliveryAddress[];
    };
    AddressList?: {
        Address: RosskoDeliveryAddress | RosskoDeliveryAddress[];
    };
    DeliveryType?: {
        delivery: RosskoDeliveryType | RosskoDeliveryType[];
    };
    PaymentType?: {
        payment: { id: string | number; name: string } | { id: string | number; name: string }[];
    };
    CompanyList?: {
        company: { id: string | number; name: string } | { id: string | number; name: string }[];
    };
}

export interface SearchPerformanceMetric {
  supplier: string;
  time: number; // in milliseconds
  count: number;
  status: 'success' | 'error';
  error?: string;
}

export interface RosskoWave {
  deliveryStart: string;
  deliveryEnd: string;
  timeLimit: string;
}

export interface RosskoDelivery {
  id: string;
  name: string;
  waves: RosskoWave[];
}

export interface SupplierConfig {
  name: string;
  type: 'autoeuro' | 'rossko';
  apiBaseUrl: string;
  apiKey1: string;
  apiKey2?: string;
  addressIds?: string[];
  note?: string;
  minDeliveryAmount?: number;
  managerPhone?: string;
}

export interface RosskoDeliveryPoint {
  id: string;
  address: string;
}

export interface RosskoWaveInfo {
  guid: string;
  days: { day: string[] };
  from: string;
  to: string;
}

export interface RosskoBrokenWave {
  delivery_point: RosskoDeliveryPoint;
  info: RosskoWaveInfo;
}

// Types for Rossko GetSettlements API
export interface RosskoCustomer {
    id: string;
    name: string;
    balance: string;
}

export interface RosskoSettlementsInfo {
    balance: string;
    type: string;
    currency: string;
    Customers?: RosskoCustomer | RosskoCustomer[];
}

export interface RosskoDocument {
    date: string;
    name: string;
    credit: string;
    balance: string;
    payer: string;
    status: string;
    orderId?: string;
    daysRemaining?: string;
}

export interface RosskoSettlementsDocuments {
    total: string;
    limit: string;
    offset: string;
    List?: RosskoDocument | RosskoDocument[];
}

export interface RosskoSettlementsResult {
    success: string;
    message?: string;
    Info?: RosskoSettlementsInfo;
    Documents?: RosskoSettlementsDocuments;
}

export interface MarkupRule {
  id: string;
  from: number;
  to: number;
  percentage: number;
}

export type RoundingOption = 'none' | 'ruble' | 'ten_rubles' | 'hundred_rubles';

export interface SearchSettings {
  maxPriceOffers: number;
  maxDeliveryOffers: number;
  requestTimeout: number; // in seconds
}

export interface PartGroupType {
  productId: string;
  brand: string;
  code: string;
  name: string;
  bestOffer: Part & { sellingPrice: number };
  otherOffers: (Part & { sellingPrice: number })[];
}

export interface UserProfile {
  uid: string;
  email: string;
  role: 'admin' | 'employee';
  createdAt: any;
}

// FIX: Export View type to be used across components
export type View = 'search' | 'orders' | 'cart' | 'favorites' | 'finances' | 'settings' | 'delivery-board' | 'client-baskets' | 'employees' | 'profile';
