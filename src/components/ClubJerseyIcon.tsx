import React from 'react';
import { Club } from '../game/types';

interface Props {
  club: Club;
  size?: number;
}

export const ClubJerseyIcon: React.FC<Props> = ({ club, size = 34 }) => {
  const { primary, secondary, accent, pattern } = club.kit;
  const sleeveColor = pattern === 'sleeves' ? secondary : primary;
  const clipId = `jersey-${club.id}-${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-sm"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M7 4h10l3 4-2 2-2-1v11H8V9L6 10 4 8l3-4z" />
        </clipPath>
      </defs>

      {/* Sleeves & Body Outline */}
      <path
        d="M7 4h10l3 4-2 2-2-1v11H8V9L6 10 4 8l3-4z"
        fill={primary}
        stroke="#0f172a"
        strokeWidth="1.4"
        strokeLinejoin="miter"
      />

      <g clipPath={`url(#${clipId})`}>
        {pattern === 'stripes' && (
          <>
            <rect x="8" y="4" width="2.2" height="16" fill={secondary} />
            <rect x="13.8" y="4" width="2.2" height="16" fill={secondary} />
          </>
        )}
        {pattern === 'hoops' && (
          <>
            <rect x="4" y="7" width="16" height="2.4" fill={secondary} />
            <rect x="4" y="12" width="16" height="2.4" fill={secondary} />
            <rect x="4" y="17" width="16" height="2.4" fill={secondary} />
          </>
        )}
        {pattern === 'band' && (
          <>
            <rect x="4" y="9" width="16" height="2.5" fill={secondary} />
            <rect x="4" y="11.5" width="16" height="1.5" fill={accent} />
          </>
        )}
        {pattern === 'sleeves' && (
          <>
            <rect x="3" y="4" width="5" height="7" fill={sleeveColor} />
            <rect x="16" y="4" width="5" height="7" fill={sleeveColor} />
          </>
        )}
        {pattern === 'sash' && (
          <polygon points="7,4 11,4 17,20 13,20" fill={secondary} />
        )}
        {pattern === 'half' && (
          <rect x="12" y="4" width="8" height="16" fill={secondary} />
        )}
      </g>

      {/* Collar trim */}
      <path d="M9.5 4h5l-2.5 2.5L9.5 4z" fill={accent} stroke="#0f172a" strokeWidth="0.7" />

      {/* Outer crisp outline reinforcement */}
      <path
        d="M7 4h10l3 4-2 2-2-1v11H8V9L6 10 4 8l3-4z"
        stroke="#0f172a"
        strokeWidth="1.2"
        fill="none"
      />
    </svg>
  );
};
