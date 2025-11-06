
export const isFastDelivery = (deliveryTimeStr: string | null): boolean => {
    if (!deliveryTimeStr) return false;
    
    const deliveryDate = new Date(deliveryTimeStr.replace(' ', 'T'));
    if (isNaN(deliveryDate.getTime())) return false;
    
    const now = new Date();
    const hoursDifference = (deliveryDate.getTime() - now.getTime()) / (1000 * 60 * 60);
    
    // Считаем доставку быстрой, если она в течение следующих 24 часов.
    return hoursDifference > 0 && hoursDifference <= 24;
};

export const getStatusClasses = (status: string): string => {
    const lowerStatus = status.toLowerCase();
    
    if (lowerStatus.includes('отказан') || lowerStatus.includes('отменен') || lowerStatus.includes('отменён')) {
        // "Отменен" / "Отказан" - красный
        return 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300';
    }
    if (lowerStatus.includes('комплектуется') || lowerStatus.includes('резерв')) {
        // "Комплектуется" / "Резерв" - оранжевый
        return 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300';
    }
    if (lowerStatus.includes('доставлен') || lowerStatus.includes('выполнен') || lowerStatus.includes('completed')) {
        // "Доставлен" / "Выполнен" - голубой
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300';
    }
    // Любой другой активный статус - зеленый
    return 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300';
};
