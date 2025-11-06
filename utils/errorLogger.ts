
export interface LogEntry {
  id: number;
  timestamp: Date;
  message: string;
  context?: string;
}

type Listener = (errors: LogEntry[]) => void;

let listeners: Listener[] = [];
let errors: LogEntry[] = [];
let errorCounter = 0;

const notifyListeners = () => {
  for (const listener of listeners) {
    listener([...errors]);
  }
};

const errorLogger = {
  log: (message: string, context?: string): void => {
    console.error(`[${context || 'General'}]: ${message}`);
    const newError: LogEntry = {
      id: errorCounter++,
      timestamp: new Date(),
      message: message,
      context: context,
    };
    errors = [newError, ...errors]; // Add new errors to the top
    notifyListeners();
  },

  subscribe: (listener: Listener): (() => void) => {
    listeners.push(listener);
    // Immediately notify the new listener with the current state
    listener([...errors]);

    // Return an unsubscribe function
    return () => {
      listeners = listeners.filter(l => l !== listener);
    };
  },

  clear: (): void => {
    errors = [];
    notifyListeners();
  },

  getErrors: (): LogEntry[] => {
    return [...errors];
  }
};

export default errorLogger;
