
import React, { useState } from 'react';
import { ChevronIcon } from './icons';

interface CalendarProps {
  value: string; // YYYY-MM-DD
  onChange: (date: string) => void;
}

const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const dayNames = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

// Helper to parse YYYY-MM-DD string as a local date, avoiding timezone issues.
const parseLocal_YYYY_MM_DD = (dateStr: string): Date | null => {
    if (!dateStr) return null;
    const parts = dateStr.split('-');
    if (parts.length !== 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1; // JS months are 0-indexed
    const day = parseInt(parts[2], 10);
    if (isNaN(year) || isNaN(month) || isNaN(day)) return null;
    return new Date(year, month, day);
}


const CalendarComponent: React.FC<CalendarProps> = ({ value, onChange }) => {
  const initialDate = parseLocal_YYYY_MM_DD(value) || new Date();

  const [displayDate, setDisplayDate] = useState(initialDate);
  const selectedDate = parseLocal_YYYY_MM_DD(value);
  if (selectedDate) selectedDate.setHours(0,0,0,0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const year = displayDate.getFullYear();
  const month = displayDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const startDay = (firstDayOfMonth === 0) ? 6 : firstDayOfMonth - 1; 
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const handlePrevMonth = () => {
    setDisplayDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setDisplayDate(new Date(year, month + 1, 1));
  };
  
  const handleDateClick = (day: number) => {
      const newDate = new Date(year, month, day);
      // Format to YYYY-MM-DD string manually to avoid timezone conversions from toISOString()
      const y = newDate.getFullYear();
      const m = String(newDate.getMonth() + 1).padStart(2, '0');
      const d = String(newDate.getDate()).padStart(2, '0');
      const formattedDate = `${y}-${m}-${d}`;
      onChange(formattedDate);
  };
  
  const renderCells = () => {
    const cells = [];
    for (let i = 0; i < startDay; i++) {
        cells.push(<div key={`empty-${i}`} className="w-10 h-10"></div>);
    }
    for (let day = 1; day <= daysInMonth; day++) {
        const currentDate = new Date(year, month, day);
        currentDate.setHours(0,0,0,0);

        const isSelected = selectedDate && currentDate.getTime() === selectedDate.getTime();
        const isToday = currentDate.getTime() === today.getTime();
        
        const classes = [
          "w-10 h-10 flex items-center justify-center rounded-full cursor-pointer transition-colors text-sm",
          isToday && !isSelected ? "bg-blue-100 text-blue-600 font-semibold" : "",
          isSelected ? "bg-blue-600 text-white font-bold" : "hover:bg-gray-100",
          currentDate < today ? "text-gray-400 cursor-not-allowed pointer-events-none" : "text-gray-800",
        ].filter(Boolean).join(" ");

        cells.push(
          <div key={day} className={classes} onClick={() => currentDate >= today && handleDateClick(day)}>
            {day}
          </div>
        );
    }
    return cells;
  };

  return (
    <div className="bg-white rounded-lg shadow-2xl border p-4 w-80">
      <div className="flex justify-between items-center mb-4">
        <button onClick={handlePrevMonth} className="p-2 rounded-full hover:bg-gray-100" type="button" aria-label="Предыдущий месяц">
          <ChevronIcon isExpanded={true} className="w-5 h-5 rotate-90" />
        </button>
        <span className="font-semibold text-gray-800">{monthNames[month]} {year}</span>
        <button onClick={handleNextMonth} className="p-2 rounded-full hover:bg-gray-100" type="button" aria-label="Следующий месяц">
          <ChevronIcon isExpanded={false} className="w-5 h-5 -rotate-90" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-gray-500 mb-2">
        {dayNames.map(day => <div key={day}>{day}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {renderCells()}
      </div>
    </div>
  );
};

export default CalendarComponent;
