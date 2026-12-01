'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const [isDay, setIsDay] = useState(false);

  useEffect(() => {
    const sync = () => {
      const saved = localStorage.getItem('ipl_theme');
      const day = saved === 'day';
      setIsDay(day);
      document.documentElement.classList.toggle('day-mode', day);
    };
    sync();
    window.addEventListener('ipl-theme-change', sync);
    return () => window.removeEventListener('ipl-theme-change', sync);
  }, []);

  const toggle = () => {
    const currentlyDay = document.documentElement.classList.contains('day-mode');
    const next = !currentlyDay;
    localStorage.setItem('ipl_theme', next ? 'day' : 'night');
    document.documentElement.classList.toggle('day-mode', next);
    setIsDay(next);
    window.dispatchEvent(new Event('ipl-theme-change'));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDay ? 'Switch to Night Mode' : 'Switch to Day Mode'}
      className={`inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-slate-200 shadow-sm transition hover:border-amber-400/60 hover:text-amber-300 ${className}`}
    >
      {isDay ? (
        <>
          <Moon className="h-3.5 w-3.5 text-sky-500" />
          <span>Night Mode</span>
        </>
      ) : (
        <>
          <Sun className="h-3.5 w-3.5 text-amber-400" />
          <span>Day Mode</span>
        </>
      )}
    </button>
  );
}
