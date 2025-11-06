// FIX: Import ROSSKO_ORDER_STATUSES to be used in getOrderItems
import { AUTOEURO_API_BASE_URL, AUTOEURO_API_KEY, ROSSKO_API_BASE_URL, ROSSKO_API_KEY1, ROSSKO_API_KEY2, ROSSKO_ORDER_STATUSES } from '../constants';
// FIX: Correctly import types from the dedicated types file
import type { ApiResponse, Brand, Part, Order, OrderItem, Status, Balance, Payer, RosskoCheckoutDetails, CartItem, SearchPerformanceMetric, RosskoDelivery, RosskoWave, SupplierConfig, RosskoBrokenWave, RosskoSettlementsResult, MarkupRule, RoundingOption, SearchSettings } from '../types';
import errorLogger from '../utils/errorLogger';
import apiLogger from '../utils/apiLogger';

// Используем рабочие ID из предоставленного примера успешного вызова
const ROSSKO_DELIVERY_ID = '000000001';


export const getSupplierConfigs = (): SupplierConfig[] => {
  try {
    const configStr = localStorage.getItem('supplierConfigs');
    if (configStr) {
      const configs: SupplierConfig[] = JSON.parse(configStr);
      // Basic validation and migration from old format
      if (Array.isArray(configs) && configs.length > 0) {
        return configs.map(c => {
          if (c && (c as any).apiKey && !c.apiKey1) { // Migration from old structure
            c.apiKey1 = (c as any).apiKey;
            delete (c as any).apiKey;
          }
          if (c && !c.type) { // Add type if missing for older configs
             c.type = c.apiKey2 ? 'rossko' : 'autoeuro';
          }
          // Migration from addressId to addressIds
          if (c && (c as any).addressId && !c.addressIds) {
            c.addressIds = [(c as any).addressId];
            delete (c as any).addressId;
          }
          return c;
        }).filter(c => c && c.name && c.apiBaseUrl && c.apiKey1);
      }
    }
  } catch (error: any) {
    errorLogger.log(error.message, 'getSupplierConfigs');
    console.error("Failed to read or parse supplier configs from localStorage", error);
  }
  
  // Return defaults if no valid config is found
  return [
    { name: 'Autoeuro', type: 'autoeuro', apiBaseUrl: AUTOEURO_API_BASE_URL, apiKey1: AUTOEURO_API_KEY },
    { name: 'Rossko', type: 'rossko', apiBaseUrl: ROSSKO_API_BASE_URL, apiKey1: ROSSKO_API_KEY1, apiKey2: ROSSKO_API_KEY2 }
  ];
};

export const getMarkupRules = (): MarkupRule[] => {
  try {
    const rulesStr = localStorage.getItem('markupRules');
    if (rulesStr) {
      const rules: MarkupRule[] = JSON.parse(rulesStr);
      if (Array.isArray(rules) && rules.length > 0) {
        return rules;
      }
    }
  } catch (error: any) {
    errorLogger.log(error.message, 'getMarkupRules');
    console.error("Failed to read or parse markup rules from localStorage", error);
  }
  
  // Default rules based on the image
  return [
    { id: '1', from: 0, to: 10, percentage: 1000 },
    { id: '2', from: 11, to: 100, percentage: 300 },
    { id: '3', from: 101, to: 300, percentage: 120 },
    { id: '4', from: 301, to: 1000, percentage: 60 },
    { id: '5', from: 1001, to: 5000, percentage: 50 },
    { id: '6', from: 5001, to: 7000, percentage: 40 },
    { id: '7', from: 7001, to: 10000, percentage: 30 },
    { id: '8', from: 10001, to: 15000, percentage: 20 },
    { id: '9', from: 15001, to: 30000, percentage: 10 },
    { id: '10', from: 30001, to: 100000, percentage: 5 },
  ];
};

export const getRoundingOption = (): RoundingOption => {
  try {
    const optionStr = localStorage.getItem('roundingOption');
    if (optionStr && ['none', 'ruble', 'ten_rubles', 'hundred_rubles'].includes(JSON.parse(optionStr))) {
      return JSON.parse(optionStr) as RoundingOption;
    }
  } catch (error: any) {
    errorLogger.log(error.message, 'getRoundingOption');
    console.error("Failed to read rounding option from localStorage", error);
  }
  return 'ruble'; // Default to rounding to the nearest ruble.
};

export const getSearchSettings = (): SearchSettings => {
  const defaults: SearchSettings = {
    maxPriceOffers: 0,
    maxDeliveryOffers: 0,
    requestTimeout: 10,
  };
  try {
    const settingsStr = localStorage.getItem('searchSettings');
    if (settingsStr) {
      const savedSettings = JSON.parse(settingsStr);
      return { ...defaults, ...savedSettings };
    }
  } catch (error: any) {
    errorLogger.log(error.message, 'getSearchSettings');
    console.error("Failed to read search settings from localStorage", error);
  }
  return defaults;
};


const getPrimarySupplierConfig = (): SupplierConfig => {
    const configs = getSupplierConfigs();
    // Primary supplier is considered the first one with type 'autoeuro'
    const primaryConfig = configs.find(c => c.type === 'autoeuro') || configs[0];
    if (!primaryConfig) {
        const error = new Error("No primary supplier configured.");
        errorLogger.log(error.message, 'getPrimarySupplierConfig');
        throw error;
    }
    return primaryConfig;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  // If timeout is 0 or less, don't apply a timeout.
  if (ms <= 0) {
    return promise;
  }
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error(`Запрос превысил таймаут в ${ms / 1000}с`));
    }, ms);

    promise.then(
      (res) => {
        clearTimeout(timeoutId);
        resolve(res);
      },
      (err) => {
        clearTimeout(timeoutId);
        reject(err);
      }
    );
  });
}

async function fetchApi<T>(endpoint: string, params: Record<string, string>, config: SupplierConfig): Promise<T> {
  const logId = apiLogger.logRequest(config, `GET ${endpoint}`, params);
  const { apiBaseUrl, apiKey1 } = config;
  const targetUrl = new URL(`${apiBaseUrl}/${endpoint}/${apiKey1}`);
  Object.entries(params).forEach(([key, value]) => targetUrl.searchParams.append(key, value));
  
  const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(targetUrl.toString())}`;

  try {
    const response = await fetch(proxyUrl, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
    });
    
    const responseClone = response.clone();
    const rawData = await response.json().catch(() => responseClone.text());

    if (!response.ok) {
      const errorMessage = rawData?.ERROR?.description || rawData?.ERROR?.error || `HTTP error! status: ${response.status}`;
      errorLogger.log(errorMessage, `fetchApi:${endpoint}`);
      apiLogger.logError(logId, errorMessage, rawData);
      throw new Error(errorMessage);
    }
    
    // Defensive check for API response structure. Some endpoints might return data directly.
    if (rawData && typeof rawData === 'object' && 'META' in rawData) {
        const data = rawData as ApiResponse<T>;
        if (data.META.result === 'ERROR' || data.ERROR) {
          const errorMessage = data.ERROR?.description || data.ERROR?.error || 'API returned an error';
          errorLogger.log(errorMessage, `fetchApi:${endpoint}`);
          apiLogger.logError(logId, errorMessage, data);
          throw new Error(errorMessage);
        }
        apiLogger.logResponse(logId, data, data.DATA);
        return data.DATA;
    }
    
    // If no META block, assume the raw data is the payload.
    apiLogger.logResponse(logId, rawData, rawData as T);
    return rawData as T;
  } catch (error: any) {
    errorLogger.log(error.message, `fetchApi:${endpoint}`);
    apiLogger.logError(logId, error.message);
    throw error;
  }
}

async function postApi<T>(endpoint: string, body: Record<string, any>, config: SupplierConfig): Promise<T> {
  const logId = apiLogger.logRequest(config, `POST ${endpoint}`, body);
  const { apiBaseUrl, apiKey1 } = config;
  const targetUrl = `${apiBaseUrl}/${endpoint}/${apiKey1}`;
  const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`;
  
  const formData = new URLSearchParams();
  for (const key in body) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      const value = body[key];
      if (typeof value === 'object' && value !== null) {
        formData.append(key, JSON.stringify(value));
      } else if (value !== undefined && value !== null) {
        formData.append(key, String(value));
      }
    }
  }

  try {
    const response = await fetch(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
      body: formData.toString(),
    });

    const responseClone = response.clone();
    const rawData = await response.json().catch(() => responseClone.text());

    if (!response.ok) {
      const errorMessage = rawData?.ERROR?.description || rawData?.ERROR?.error || `HTTP error! status: ${response.status}`;
      errorLogger.log(errorMessage, `postApi:${endpoint}`);
      apiLogger.logError(logId, errorMessage, rawData);
      throw new Error(errorMessage);
    }

    // Defensive check for API response structure.
    if (rawData && typeof rawData === 'object' && 'META' in rawData) {
        const data = rawData as ApiResponse<T>;
        if (data.META.result === 'ERROR' || data.ERROR) {
          const errorMessage = data.ERROR?.description || data.ERROR?.error || 'API returned an error';
          errorLogger.log(errorMessage, `postApi:${endpoint}`);
          apiLogger.logError(logId, errorMessage, data);
          throw new Error(errorMessage);
        }
        apiLogger.logResponse(logId, data, data.DATA);
        return data.DATA;
    }
    
    // If no META block, assume the raw data is the payload.
    apiLogger.logResponse(logId, rawData, rawData as T);
    return rawData as T;
  } catch (error: any) {
    errorLogger.log(error.message, `postApi:${endpoint}`);
    apiLogger.logError(logId, error.message);
    throw error;
  }
}

const parseRosskoXmlNode = (node: Element): any => {
    const obj: { [key: string]: any } = {};
    const childNodes = Array.from(node.children);

    if (childNodes.length === 0) {
        return node.textContent || '';
    }

    childNodes.forEach(child => {
        const childName = child.localName;
        const parsedChild = parseRosskoXmlNode(child);

        if (obj[childName]) {
            if (!Array.isArray(obj[childName])) {
                obj[childName] = [obj[childName]];
            }
            obj[childName].push(parsedChild);
        } else {
            obj[childName] = parsedChild;
        }
    });

    return obj;
};

async function fetchRossko(endpoint: string, params: Record<string, any>, config: SupplierConfig) {
    const logId = apiLogger.logRequest(config, `SOAP ${endpoint}`, params);
    const { apiBaseUrl, apiKey1, apiKey2 } = config;
    if (!apiKey1 || !apiKey2) {
      const error = new Error(`Rossko API keys are not configured for supplier: ${config.name}`);
      errorLogger.log(error.message, 'fetchRossko');
      apiLogger.logError(logId, error.message);
      throw error;
    }

    const ns = "http://api.rossko.ru/";
    
    const objectToXml = (data: any): string => {
        return Object.entries(data).map(([key, value]) => {
            if (value === null || value === undefined) return '';
            
            // Special cases for specific array structures
            if (key === 'order_ids' && Array.isArray(value)) {
                const idsXml = value.map(id => `<id>${id}</id>`).join('');
                return `<order_ids>${idsXml}</order_ids>`;
            }
            if (key === 'guid_list' && Array.isArray(value)) {
                const guidsXml = value.map(guid => `<guid>${guid}</guid>`).join('');
                return `<guid_list>${guidsXml}</guid_list>`;
            }

            // General array handling (for <Part>...</Part><Part>...</Part>)
            if (Array.isArray(value)) {
                return value.map(item => `<${key}>${objectToXml(item)}</${key}>`).join('');
            }
            
            // Nested object handling
            if (typeof value === 'object') {
                return `<${key}>${objectToXml(value)}</${key}>`;
            }

            // Simple key-value pair
            return `<${key}>${value}</${key}>`;
        }).join('');
    };
    
    const paramsXml = objectToXml(params);

    const soapBody = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <${endpoint} xmlns="${ns}">
      <KEY1>${apiKey1}</KEY1>
      <KEY2>${apiKey2}</KEY2>
      ${paramsXml}
    </${endpoint}>
  </soap:Body>
</soap:Envelope>`;
    
    const fullUrl = `${apiBaseUrl}/service/v2.1/${endpoint}`;
    const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(fullUrl)}`;

    try {
        const response = await fetch(proxyUrl, {
            method: 'POST',
            headers: { 
                'Content-Type': 'text/xml; charset=utf-8',
                'SOAPAction': `${ns}${endpoint}`
            },
            body: soapBody,
        });
        
        const responseText = await response.text();

        if (!response.ok) {
            console.error("Rossko API raw error response:", responseText);
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(responseText, "text/xml");
            const faultString = xmlDoc.querySelector("faultstring")?.textContent;
            const errorMessage = `Rossko API SOAP Fault: ${faultString || `HTTP error! status: ${response.status}. Response: ${responseText}`}`;
            errorLogger.log(errorMessage, `fetchRossko:${endpoint}`);
            apiLogger.logError(logId, errorMessage, responseText);
            throw new Error(errorMessage);
        }
        
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(responseText, "text/xml");

        let resultNodeName = endpoint;
        if (resultNodeName.startsWith('Get')) {
            resultNodeName = resultNodeName.substring(3);
        }
        resultNodeName = `${resultNodeName}Result`;

        const resultNode = xmlDoc.querySelector(resultNodeName);

        if (!resultNode) {
            console.error("Rossko full response:", responseText);
            const errorMessage = `'${resultNodeName}' not found in Rossko SOAP response.`;
            errorLogger.log(errorMessage, `fetchRossko:${endpoint}`);
            apiLogger.logError(logId, errorMessage, responseText);
            throw new Error(errorMessage);
        }

        const parsedData = parseRosskoXmlNode(resultNode);
        
        const successValue = parsedData.Success || parsedData.success;
        if (successValue && successValue !== 'true' && successValue !== '1') {
            const errorMessage = parsedData.message || 'Rossko API returned an error';
            errorLogger.log(errorMessage, `fetchRossko:${endpoint}`);
            apiLogger.logError(logId, errorMessage, parsedData);
            throw new Error(errorMessage);
        }

        apiLogger.logResponse(logId, responseText, parsedData);
        return parsedData;
    } catch (error: any) {
        errorLogger.log(error.message, `fetchRossko:${endpoint}`);
        apiLogger.logError(logId, error.message);
        throw error;
    }
}

export async function getRosskoCheckoutDetails(config: SupplierConfig): Promise<RosskoCheckoutDetails> {
  const response = await fetchRossko('GetCheckoutDetails', {}, config);
  // A more generic check to see if we got a plausible object back.
  if (response && (response.DeliveryType || response.AddressList || response.PaymentType || response.DeliveryAddress)) {
      return response as RosskoCheckoutDetails;
  }
  console.error("Rossko GetCheckoutDetails parsed response:", response);
  const error = new Error("Invalid structure in GetCheckoutDetails response. Check API keys or account settings.");
  errorLogger.log(error.message, 'getRosskoCheckoutDetails');
  throw error;
}

export const searchBrandsByCode = async (code: string): Promise<{ brands: Brand[], performance: SearchPerformanceMetric[] }> => {
  const configs = getSupplierConfigs();
  const settings = getSearchSettings();
  const timeoutMs = settings.requestTimeout > 0 ? settings.requestTimeout * 1000 : 0; // 0 means no timeout

  const promises = configs.map(async (config) => {
    const startTime = performance.now();
    try {
      let brands: Brand[] = [];
      if (config.type === 'rossko') {
        if (!config.addressIds || config.addressIds.length === 0) {
            throw new Error(`Не выбраны адреса доставки для поставщика Rossko (${config.name}) в настройках.`);
        }
        
        const searchPromises = config.addressIds.map(addressId => 
            withTimeout(fetchRossko('GetSearch', { 
              text: code,
              delivery_id: ROSSKO_DELIVERY_ID,
              address_id: addressId,
            }, config), timeoutMs)
        );
        
        const responses = await Promise.all(searchPromises);
        
        const extractedBrands: Brand[] = [];
        const brandSet = new Set<string>();

        const collectBrands = (part: any) => {
          if (!part) return;
          if (part.brand && !brandSet.has(part.brand.toUpperCase())) {
            brandSet.add(part.brand.toUpperCase());
            extractedBrands.push({ brand: part.brand, code: part.partnumber, name: part.name || part.brand });
          }

          if (part.crosses && part.crosses.Part) {
            const crossParts = Array.isArray(part.crosses.Part) ? part.crosses.Part : [part.crosses.Part];
            crossParts.forEach(collectBrands);
          }
        };

        responses.forEach(response => {
            const partsList = response.PartsList && response.PartsList.Part 
                ? (Array.isArray(response.PartsList.Part) ? response.PartsList.Part : [response.PartsList.Part]) 
                : [];
            partsList.forEach(collectBrands);
        });

        brands = extractedBrands;

      } else { // 'autoeuro'
        brands = await withTimeout(fetchApi<Brand[]>('search_brands', { code }, config), timeoutMs);
      }
      const endTime = performance.now();
      return {
        supplier: config.name,
        status: 'success' as const,
        time: endTime - startTime,
        count: brands.length,
        data: brands
      };
    } catch (err: any) {
      const endTime = performance.now();
      console.error(`Failed to fetch brands from ${config.name}:`, err.message);
      errorLogger.log(err.message, `searchBrandsByCode:${config.name}`);
      return {
        supplier: config.name,
        status: 'error' as const,
        time: endTime - startTime,
        count: 0,
        error: err.message,
        data: [] as Brand[]
      };
    }
  });

  const results = await Promise.all(promises);
  
  const allBrands = results.flatMap(r => r.data);
  // FIX: Renamed `performance` to `performanceMetrics` to avoid shadowing the global `performance` object.
  const performanceMetrics: SearchPerformanceMetric[] = results.map(({ data, ...perf }) => perf);
  
  // Deduplicate brands by brand name
  const uniqueBrands = Array.from(new Map(allBrands.map(b => [b.brand.toUpperCase(), b])).values());
  
  return { brands: uniqueBrands, performance: performanceMetrics };
};

export const searchParts = async (brand: string, code: string, deliveryKey: string): Promise<{ parts: Part[], performance: SearchPerformanceMetric[] }> => {
  const configs = getSupplierConfigs();
  const settings = getSearchSettings();
  const timeoutMs = settings.requestTimeout > 0 ? settings.requestTimeout * 1000 : 0; // 0 means no timeout

  const promises = configs.map(async (config) => {
    const startTime = performance.now();
    try {
      let parts: Part[] = [];
      if (config.type === 'rossko') {
        if (!config.addressIds || config.addressIds.length === 0) {
            throw new Error(`Не выбраны адреса доставки для поставщика Rossko (${config.name}) в настройках.`);
        }
        
        const searchPromises = config.addressIds.map(addressId => 
            withTimeout(fetchRossko('GetSearch', {
              text: `${code} ${brand}`,
              delivery_id: ROSSKO_DELIVERY_ID,
              address_id: addressId,
            }, config), timeoutMs)
        );

        const responses = await Promise.all(searchPromises);
            
        const allParts: Part[] = [];
        const offerKeySet = new Set<string>();

        const mapRosskoItemToParts = (item: any, isCross: boolean): Part[] => {
            const resultingParts: Part[] = [];
            const stocks = item.stocks && item.stocks.stock ? (Array.isArray(item.stocks.stock) ? item.stocks.stock : [item.stocks.stock]) : [];
            
            if (stocks.length > 0) {
                for (const stock of stocks) {
                      const stockCountStr = String(stock.count);
                    const stockCount = stockCountStr.includes('>') ? 99 : parseInt(stockCountStr, 10);
                    if (isNaN(stockCount) || stockCount <= 0) continue;

                    const offer_key = `${config.name}-${item.guid}-${stock.id}`;
                    if (offerKeySet.has(offer_key)) continue;
                    offerKeySet.add(offer_key);

                    const part: Part = {
                        offer_key: offer_key,
                        stock: stockCount,
                        cross: isCross ? 1 : null,
                        brand: item.brand,
                        code: item.partnumber,
                        name: item.name,
                        packing: String(stock.multiplicity || 1),
                        price: stock.price,
                        currency: 'RUB',
                        amount: stockCount,
                        unit: 'шт.',
                        return: 1, // Rossko does not provide this, assuming return is possible
                        order_before: null, // No data
                        delivery_time: stock.delivery ? `${stock.delivery} дн.` : null,
                        delivery_time_start: stock.deliveryStart || null,
                        delivery_time_max: stock.deliveryEnd || null,
                        rejects: 0, // No data
                        dealer: 0,  // No data
                        warehouse_name: stock.description,
                        warehouse_key: stock.id,
                        product_id: `${config.name}-${item.guid}`,
                        ttl: 300, // No data, assuming 5 mins
                        supplier: config.name
                    };
                    resultingParts.push(part);
                }
            }
            return resultingParts;
        }
        
        responses.forEach(response => {
            const partsList = response.PartsList && response.PartsList.Part ? (Array.isArray(response.PartsList.Part) ? response.PartsList.Part : [response.PartsList.Part]) : [];
            for (const item of partsList) {
                allParts.push(...mapRosskoItemToParts(item, false));
                const crosses = item.crosses && item.crosses.Part ? (Array.isArray(item.crosses.Part) ? item.crosses.Part : [item.crosses.Part]) : [];
                for (const crossItem of crosses) {
                    allParts.push(...mapRosskoItemToParts(crossItem, true));
                }
            }
        });
        
        parts = allParts;
      } else { // 'autoeuro'
        const itemsData = await withTimeout(fetchApi<any>('search_items', {
          brand,
          code,
          delivery_key: deliveryKey,
          with_crosses: '1',
          with_offers: '1',
        }, config), timeoutMs);

        let items: Part[] = [];
        if (Array.isArray(itemsData)) {
            items = itemsData;
        } else if (itemsData && typeof itemsData === 'object' && itemsData !== null) {
            // The API may return an object where a key holds the array of items.
            const potentialItemsArray = Object.values(itemsData).find(Array.isArray);
            if (potentialItemsArray) {
                items = potentialItemsArray as Part[];
            } 
            // The API may return a single item object directly. We check for a key
            // unique to a Part object to identify this case.
            else if ('offer_key' in itemsData) {
                items = [itemsData as Part];
            }
        }
        
        parts = items.map(p => ({ ...p, supplier: config.name }));
      }
      const endTime = performance.now();
      return {
        supplier: config.name,
        status: 'success' as const,
        time: endTime - startTime,
        count: parts.length,
        data: parts
      };
    } catch (err: any) {
      const endTime = performance.now();
      console.error(`Failed to fetch parts from ${config.name}:`, err.message);
      errorLogger.log(err.message, `searchParts:${config.name}`);
      return {
        supplier: config.name,
        status: 'error' as const,
        time: endTime - startTime,
        count: 0,
        error: err.message,
        data: [] as Part[]
      };
    }
  });

  const results = await Promise.all(promises);
  const allParts = results.flatMap(r => r.data);
  // FIX: Renamed `performance` to `performanceMetrics` to avoid shadowing the global `performance` object.
  const performanceMetrics: SearchPerformanceMetric[] = results.map(({ data, ...perf }) => perf);

  return { parts: allParts, performance: performanceMetrics };
};

export interface CreateOrderParams {
  deliveryKey: string;
  payerKey: string;
  items: { offer_key: string; quantity: number; price?: string | number; comment?: string }[];
  waitAllGoods?: 0 | 1;
  comment?: string;
  deliveryDate?: string;
}

export const createOrder = ({
  deliveryKey,
  payerKey,
  items,
  waitAllGoods = 1,
  comment,
  deliveryDate,
}: CreateOrderParams): Promise<{ order_id: number; result: boolean; result_description: string; }> => {
  const config = getPrimarySupplierConfig(); // Orders are placed with the primary supplier
  const body: { [key: string]: any } = {
    delivery_key: deliveryKey,
    payer_key: payerKey,
    stock_items: items,
    wait_all_goods: waitAllGoods,
  };

  if (comment) {
    body.comment = comment;
  }
  if (deliveryDate) {
    body.delivery_date = deliveryDate;
  }

  return postApi('create_order', body, config);
};

export interface CreateRosskoOrderParams {
  paymentId: string;
  requisiteId: string;
  contact: { name: string; phone: string; comment: string };
  deliveryParts: boolean;
  items: CartItem[];
  deliveryId: string;
  addressId: string;
}

export const createRosskoOrder = async (params: CreateRosskoOrderParams, config: SupplierConfig): Promise<{ order_ids: string[]; success: boolean; message?: string }> => {
  if (!config.apiKey1 || !config.apiKey2) {
    const error = new Error(`Rossko API keys are not configured for supplier: ${config.name}`);
    errorLogger.log(error.message, 'createRosskoOrder');
    throw error;
  }

  const endpoint = 'GetCheckout';

  const parsedData = await fetchRossko(endpoint, {
    delivery: { delivery_id: params.deliveryId, address_id: params.addressId },
    payment: { payment_id: params.paymentId, requisite_id: params.requisiteId },
    contact: params.contact,
    delivery_parts: params.deliveryParts,
    PARTS: { Part: params.items.map(item => ({
        partnumber: item.code,
        brand: item.brand,
        stock: item.warehouse_key,
        count: item.quantity,
        comment: ''
    }))}
  }, config);

  if (parsedData.success !== 'true') {
      const errorItems = parsedData.ItemsErrorList?.ItemError;
      let errorMessage = "Rossko API вернул ошибку при оформлении заказа.";
      if(errorItems) {
          const errors = Array.isArray(errorItems) ? errorItems : [errorItems];
          errorMessage += " Детали: " + errors.map((e: any) => `${e.brand} ${e.partnumber} (склад ${e.stock}): ${e.message}`).join('; ');
      }
      errorLogger.log(errorMessage, 'createRosskoOrder');
      throw new Error(errorMessage);
  }
  
  const orderIdsNode = parsedData.OrderIDS;
  let order_ids: string[] = [];
  if (orderIdsNode && orderIdsNode.id) {
      const ids = orderIdsNode.id;
      order_ids = Array.isArray(ids) ? ids.map(String) : [String(ids)];
  }
  
  return {
      order_ids,
      success: true,
      message: parsedData.message
  };
};


export const getOrders = async (payerKey: string): Promise<Order[]> => {
    const configs = getSupplierConfigs();
    const today = new Date();
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(today.getDate() - 90);

    const formatDate = (date: Date) => date.toISOString().split('T')[0];
    const startDate = formatDate(ninetyDaysAgo);
    const endDate = formatDate(today);

    const promises = configs.map(config => {
        if (config.type === 'autoeuro') {
            if (!payerKey) return Promise.resolve([]);
            
            const filters = {
                dates: { from: startDate, to: endDate },
                payer_key: payerKey,
            };
            return postApi<{ order_id: number; order_date: string; status: string; order_sum?: number }[]>('get_orders', { filters }, config)
                .then(orders => orders.map(o => ({
                    ...o,
                    order_id: `${config.name}-${o.order_id}`,
                    supplier: config.name,
                } as Order)))
                .catch(err => {
                    console.error(`Failed to fetch orders from ${config.name}:`, err.message);
                    errorLogger.log(err.message, `getOrders:autoeuro`);
                    return [];
                });
        } else if (config.type === 'rossko') {
            return fetchRossko('GetOrders', { start_date: startDate, end_date: endDate }, config)
                .then(response => {
                    if (!response || !response.OrdersList || !response.OrdersList.Order) {
                        return [];
                    }
                    const rosskoOrders = Array.isArray(response.OrdersList.Order) ? response.OrdersList.Order : [response.OrdersList.Order];
                    
                    return rosskoOrders.map((ro: any): Order => {
                        const [datePart, timePart] = (ro.created_date || '').split(' ');
                        const [day, month, year] = (datePart || '').split('.');
                        const isoDate = (year && month && day) ? `${year}-${month}-${day}T${timePart || '00:00:00'}` : new Date().toISOString();

                        let orderStatus = 'Статус не указан'; // Default status

                        if (ro.parts && ro.parts.part) {
                            const parts = Array.isArray(ro.parts.part) ? ro.parts.part : [ro.parts.part];
                            if (parts.length > 0) {
                                // Use a Set to find unique status IDs
                                const statusIds = new Set(parts.map(p => parseInt(p.status, 10)).filter(id => !isNaN(id)));
                                
                                if (statusIds.size === 1) {
                                    // If all parts have the same status, use it
                                    const singleStatusId = statusIds.values().next().value;
                                    orderStatus = ROSSKO_ORDER_STATUSES[singleStatusId] || 'Неизвестный статус';
                                } else if (statusIds.size > 1) {
                                    // If parts have different statuses, use a general status
                                    orderStatus = 'В обработке';
                                }
                            }
                        }

                        return {
                            order_id: `${config.name}-${ro.id}`,
                            order_date: isoDate,
                            status: orderStatus,
                            order_sum: parseFloat(ro.total_price),
                            supplier: config.name,
                        };
                    });
                })
                .catch(err => {
                    console.error(`Failed to fetch orders from ${config.name}:`, err.message);
                    errorLogger.log(err.message, `getOrders:rossko`);
                    return [];
                });
        }
        return Promise.resolve([]);
    });

    const results = await Promise.all(promises);
    return results.flat().sort((a, b) => new Date(b.order_date).getTime() - new Date(a.order_date).getTime());
};

export const getOrderItems = async (orderId: string): Promise<OrderItem[]> => {
    const firstHyphenIndex = orderId.indexOf('-');
    if (firstHyphenIndex === -1) {
        const error = new Error("Invalid order ID format. Expected 'SupplierName-OrderID'.");
        errorLogger.log(error.message, 'getOrderItems');
        throw error;
    }
    const supplierName = orderId.substring(0, firstHyphenIndex);
    const realId = orderId.substring(firstHyphenIndex + 1);

    const configs = getSupplierConfigs();
    const config = configs.find(c => c.name === supplierName);

    if (!config) {
        const error = new Error(`Supplier config for '${supplierName}' not found.`);
        errorLogger.log(error.message, 'getOrderItems');
        throw error;
    }

    if (config.type === 'autoeuro') {
        const itemsData = await postApi<any>('get_orders', { orders: [realId] }, config);
        // FIX: The API may return an object where a key (like the order ID) holds the array of items,
        // or it might return the array of items directly. This logic handles both cases by finding
        // the first array within the response object or using the response if it's already an array.
        let items: any[] = [];
        if (Array.isArray(itemsData)) {
          items = itemsData;
        } else if (itemsData && typeof itemsData === 'object') {
          const potentialItems = Object.values(itemsData).find(Array.isArray);
          if (potentialItems) {
            items = potentialItems;
          }
        }
        
        return items.map((item: any) => ({
            ...item,
            quantity: item.amount,
            status_id: item.status_id ? parseInt(item.status_id, 10) : -1,
        }));
    } else if (config.type === 'rossko') {
        const response = await fetchRossko('GetOrders', { order_ids: [realId] }, config);
        
        if (!response || !response.OrdersList || !response.OrdersList.Order) {
            const error = new Error(`Order ${realId} not found in Rossko.`);
            errorLogger.log(error.message, 'getOrderItems:rossko');
            throw error;
        }
        
        const rosskoOrder: any = Array.isArray(response.OrdersList.Order) ? response.OrdersList.Order[0] : response.OrdersList.Order;
        
        if (!rosskoOrder.parts || !rosskoOrder.parts.part) {
            return [];
        }
        
        const rosskoParts = Array.isArray(rosskoOrder.parts.part) ? rosskoOrder.parts.part : [rosskoOrder.parts.part];

        return rosskoParts.map((part: any): OrderItem => {
            const statusId = parseInt(part.status, 10);
            return {
                brand: part.brand,
                code: part.partnumber,
                name: part.name,
                price: part.price,
                quantity: parseInt(part.count, 10),
                status: ROSSKO_ORDER_STATUSES[statusId] || 'Неизвестный статус',
                status_id: statusId,
            };
        });
    }
    
    return [];
};

export const getStatuses = async (): Promise<Status[]> => {
  const config = getPrimarySupplierConfig();
  const data = await fetchApi<any[]>('get_statuses', {}, config);
  return data.map(s => ({
    ...s,
    status_id: parseInt(s.status_id, 10),
  }));
};

export const getBalance = async (): Promise<Balance> => {
  const config = getPrimarySupplierConfig();
  const data = await fetchApi<Balance[]>('get_balance', {}, config);
  if (!data || data.length === 0) {
    const error = new Error('Не удалось получить данные о балансе.');
    errorLogger.log(error.message, 'getBalance');
    throw error;
  }
  return data[0];
};

export const getPayers = (): Promise<Payer[]> => {
  const config = getPrimarySupplierConfig();
  return fetchApi<Payer[]>('get_payers', {}, config);
};

export interface GetRosskoDeliveryWavesParams {
    date: string;
    address_id: string;
}

export async function getRosskoDeliveryWaves(params: GetRosskoDeliveryWavesParams, config: SupplierConfig): Promise<RosskoDelivery[]> {
    if (!params.address_id) {
        throw new Error("Не указан адрес доставки для запроса волн Rossko.");
    }
    const response = await fetchRossko('GetDeliveryDetails', params, config);
    
    if (!response || !response.Deliveries || !response.Deliveries.Delivery) {
        return [];
    }

    const deliveries = Array.isArray(response.Deliveries.Delivery) ? response.Deliveries.Delivery : [response.Deliveries.Delivery];

    return deliveries.map((d: any): RosskoDelivery => {
        const wavesData = d.Wave ? (Array.isArray(d.Wave) ? d.Wave : [d.Wave]) : [];
        const waves = wavesData.map((w: any): RosskoWave => ({
            deliveryStart: w.deliveryStart,
            deliveryEnd: w.deliveryEnd,
            timeLimit: w.timeLimit,
        }));

        return {
            id: d.id,
            name: d.name,
            waves: waves,
        };
    });
}

export async function getRosskoBrokenWaves(config: SupplierConfig): Promise<RosskoBrokenWave[]> {
    const response = await fetchRossko('GetBrokenWave', {}, config);

    if (!response || !response.brokenWaves || !response.brokenWaves.Wave) {
        return [];
    }

    const waves = Array.isArray(response.brokenWaves.Wave) ? response.brokenWaves.Wave : [response.brokenWaves.Wave];

    // Defensive mapping to ensure object structure is correct
    return waves.map((wave: any): RosskoBrokenWave => {
        const days = wave.info?.days?.day;
        const daysArray = days ? (Array.isArray(days) ? days.map(String) : [String(days)]) : [];

        return {
            delivery_point: {
                id: wave.delivery_point?.id || 'N/A',
                address: wave.delivery_point?.address || 'Адрес не указан',
            },
            info: {
                guid: wave.info?.guid || 'N/A',
                days: { day: daysArray },
                from: wave.info?.from || 'N/A',
                to: wave.info?.to || 'N/A',
            },
        };
    });
}

export async function unblockRosskoBrokenWaves(guids: string[], config: SupplierConfig): Promise<{ success: boolean; message?: string }> {
    const response = await fetchRossko('GetBrokenWave', { guid_list: guids }, config);
    return {
        success: response.success === 'true',
        message: response.message,
    };
}

export async function getRosskoSettlements(config: SupplierConfig, offset: number = 0): Promise<RosskoSettlementsResult> {
    const params: { offset?: number } = {};
    if (offset > 0) {
        params.offset = offset;
    }
    const response = await fetchRossko('GetSettlements', params, config);

    // The parser might return single objects if there's only one, so we ensure arrays for consistency
    if (response.Info && response.Info.Customers && !Array.isArray(response.Info.Customers)) {
        response.Info.Customers = [response.Info.Customers];
    }
    if (response.Documents && response.Documents.List && !Array.isArray(response.Documents.List)) {
        response.Documents.List = [response.Documents.List];
    } else if (response.Documents && !response.Documents.List) {
        response.Documents.List = []; // Ensure List is always an array to prevent crashes
    }

    return response as RosskoSettlementsResult;
}