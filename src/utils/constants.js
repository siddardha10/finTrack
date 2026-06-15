export const PAY_FREQUENCIES = [
  { id: 'daily',     icon: '📅', label: 'Daily',     desc: 'Every day',       days: 1   },
  { id: 'weekly',    icon: '📆', label: 'Weekly',    desc: 'Every 7 days',    days: 7   },
  { id: 'biweekly',  icon: '🗓', label: 'Bi-Weekly', desc: 'Every 14 days',   days: 14  },
  { id: 'monthly',   icon: '📋', label: 'Monthly',   desc: 'Once a month',    days: 30  },
  { id: 'quarterly', icon: '📊', label: 'Quarterly', desc: 'Every 3 months',  days: 90  },
  { id: 'custom',    icon: '⚙️', label: 'Custom',    desc: 'Set your own',    days: null },
];

export const COLORS = [
  '#3b82f6','#10b981','#f59e0b','#8b5cf6','#ef4444','#06b6d4','#ec4899','#f97316'
];

export const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

export const PAYMENT_ALLOCATIONS = [
  { id: 'interest', label: 'Interest only' },
  { id: 'principal', label: 'Principal only' },
  { id: 'split', label: 'Split (both)' },
];

export const STATUS_CONFIG = {
  active:    { label: 'Active',    class: 'badge-active',    dot: '🟢' },
  overdue:   { label: 'Overdue',   class: 'badge-overdue',   dot: '🔴' },
  completed: { label: 'Completed', class: 'badge-completed', dot: '⚪' },
};
