'use client';

import { useState } from 'react';
import { IPL_FRANCHISES } from '@shared/constants';

interface TeamLogoProps {
  teamId: string;
  size?: number;
  className?: string;
}

const FRANCHISE_MAP = new Map(IPL_FRANCHISES.map((f) => [f.id, f]));
const OFFICIAL_LOGO_TEAMS = new Set([
  'csk',
  'mi',
  'rcb',
  'kkr',
  'srh',
  'dc',
  'pbks',
  'gt',
  'lsg',
  'rr',
]);

/**
 * Official IPL franchise logo with a crisp custom SVG crest fallback.
 */
export default function TeamLogo({
  teamId,
  size = 24,
  className = '',
}: TeamLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const franchise = FRANCHISE_MAP.get(teamId);
  const primary = franchise?.primaryColor ?? '#f59e0b';
  const secondary = franchise?.secondaryColor ?? '#0f172a';
  const short = franchise?.shortName ?? teamId.toUpperCase();
  const hasOfficial = OFFICIAL_LOGO_TEAMS.has(teamId) && !imgFailed;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-white/95 p-[2px] shadow-sm ring-1 ring-slate-300/60 ${className}`}
      style={{ width: size, height: size }}
      title={franchise?.name ?? short}
    >
      {hasOfficial ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/logos/${teamId}.png`}
          alt={`${short} logo`}
          width={size}
          height={size}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain drop-shadow-sm"
        />
      ) : (
        <svg
        viewBox="0 0 40 40"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label={`${short} logo`}
      >
        {/* Shield / Crest Base */}
        <path
          d="M20 2.5L35 8.5V19.5C35 28.5 28.5 35.2 20 37.8C11.5 35.2 5 28.5 5 19.5V8.5L20 2.5Z"
          fill={secondary}
          stroke={primary}
          strokeWidth="2.4"
        />
        {/* Inner Accent Ring */}
        <path
          d="M20 5.8L31.8 10.6V19.4C31.8 26.6 26.6 32.1 20 34.4C13.4 32.1 8.2 26.6 8.2 19.4V10.6L20 5.8Z"
          fill={primary}
          fillOpacity="0.16"
        />
        {/* Team-specific emblem motif */}
        {teamId === 'csk' && (
          <path
            d="M12 16L15.5 11L20 14.5L24.5 11L28 16L26.5 21H13.5L12 16Z"
            fill={primary}
          />
        )}
        {teamId === 'mi' && (
          <circle
            cx="20"
            cy="15.5"
            r="4.5"
            stroke={primary}
            strokeWidth="2.2"
          />
        )}
        {teamId === 'rcb' && (
          <path
            d="M14 17L16.5 11.5L20 14.5L23.5 11.5L26 17H14Z"
            fill={primary}
          />
        )}
        {teamId === 'kkr' && (
          <path
            d="M15 11.5H25L23.5 18.5L20 20.5L16.5 18.5L15 11.5Z"
            fill={primary}
          />
        )}
        {teamId === 'srh' && (
          <path
            d="M12.5 18.5C13.5 14 16.5 12 20 12C23.5 12 26.5 14 27.5 18.5H12.5Z"
            fill={primary}
          />
        )}
        {teamId === 'dc' && (
          <path
            d="M14 12.5L20 10L26 12.5L24.5 19L20 21L15.5 19L14 12.5Z"
            fill={primary}
          />
        )}
        {teamId === 'pbks' && (
          <path
            d="M14.5 17.5L16 11.5L20 14L24 11.5L25.5 17.5H14.5Z"
            fill={primary}
          />
        )}
        {teamId === 'gt' && (
          <path
            d="M21.5 10.5L15.5 17.5H20L18.5 22.5L24.5 15.5H20L21.5 10.5Z"
            fill={primary}
          />
        )}
        {teamId === 'lsg' && (
          <path
            d="M11.5 15.5C14.5 13 17.5 13 20 15.5C22.5 13 25.5 13 28.5 15.5L25 19H15L11.5 15.5Z"
            fill={primary}
          />
        )}
        {teamId === 'rr' && (
          <path
            d="M13 17L15.5 11.5L20 15L24.5 11.5L27 17H13Z"
            fill={primary}
          />
        )}
        {/* Short Code */}
        <text
          x="20"
          y="30.2"
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize="8.2"
          fontWeight="900"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          letterSpacing="0.4"
        >
          {short}
        </text>
      </svg>
      )}
    </span>
  );
}
