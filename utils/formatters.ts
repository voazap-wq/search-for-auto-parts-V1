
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

export const formatPrice = (price: string | number) => {
  const num = typeof price === 'string' ? parseFloat(price) : price;
  if (isNaN(num)) return price;
  return num.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
