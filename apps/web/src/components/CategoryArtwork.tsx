import React from 'react';

export function CategoryArtwork({ id }: { id: string }) {
  switch (id) {
    case 'pain-relief':
      return (
        <svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <g transform="rotate(-42 32 32)">
            <rect x="10" y="20" width="44" height="24" rx="12" fill="#E6EEF5" stroke="#CBD5E1" strokeWidth="1.5" />
            <path d="M22 20H32V44H22C15.37 44 10 38.63 10 32C10 25.37 15.37 20 22 20Z" fill="url(#capRed)" />
            <rect x="16" y="24" width="12" height="4" rx="2" fill="#FFFFFF" opacity="0.55" />
          </g>
          <defs>
            <linearGradient id="capRed" x1="10" y1="20" x2="32" y2="44" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FF5F6D" />
              <stop offset="1" stopColor="#D61F3C" />
            </linearGradient>
          </defs>
        </svg>
      );
    case 'fever-cold':
      return (
        <svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <g transform="rotate(35 32 32)">
            <rect x="25" y="10" width="14" height="34" rx="7" fill="#E2EEFA" stroke="#7AA7D9" strokeWidth="2" />
            <circle cx="32" cy="46" r="10" fill="#E13D52" stroke="#FFFFFF" strokeWidth="2" />
            <rect x="29.5" y="24" width="5" height="20" rx="2.5" fill="#E13D52" />
            <line x1="35" y1="18" x2="38" y2="18" stroke="#4F7FB5" strokeWidth="2" strokeLinecap="round" />
            <line x1="35" y1="24" x2="38" y2="24" stroke="#4F7FB5" strokeWidth="2" strokeLinecap="round" />
          </g>
        </svg>
      );
    case 'antibiotics':
      return (
        <svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M32 7L51 15V31C51 43.2 42.9 52.7 32 57C21.1 52.7 13 43.2 13 31V15L32 7Z" fill="url(#shieldBlue)" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="28" y="20" width="8" height="22" rx="2" fill="#FFFFFF" />
          <rect x="21" y="27" width="22" height="8" rx="2" fill="#FFFFFF" />
          <defs>
            <linearGradient id="shieldBlue" x1="13" y1="7" x2="51" y2="57" gradientUnits="userSpaceOnUse">
              <stop stopColor="#3B9DF5" />
              <stop offset="1" stopColor="#125EB5" />
            </linearGradient>
          </defs>
        </svg>
      );
    case 'vitamins':
      return (
        <svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="22" y="10" width="20" height="8" rx="3" fill="#D97706" />
          <rect x="18" y="18" width="28" height="32" rx="8" fill="url(#vitGold)" />
          <circle cx="32" cy="34" r="8" fill="#FFFFFF" opacity="0.92" />
          <rect x="30" y="29" width="4" height="10" rx="1.5" fill="#F59E0B" />
          <rect x="27" y="32" width="10" height="4" rx="1.5" fill="#F59E0B" />
          <path d="M12 46C14 39 20 37 24 38C23 44 19 48 12 46Z" fill="#16A34A" />
          <ellipse cx="48" cy="46" rx="6" ry="4" transform="rotate(-25 48 46)" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <defs>
            <linearGradient id="vitGold" x1="18" y1="18" x2="46" y2="50" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FBBF24" />
              <stop offset="1" stopColor="#D97706" />
            </linearGradient>
          </defs>
        </svg>
      );
    case 'digestive':
      return (
        <svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M27 12C27 18 27 21 23 24C16 29 14 40 20 47C25 53 35 53 41 46C46 40 48 30 43 24C39 19 34 19 32 23C31 19 32 16 32 12H27Z" fill="url(#stomCoral)" />
          <path d="M22 33C21 38 24 44 30 45" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.55" />
          <defs>
            <linearGradient id="stomCoral" x1="16" y1="12" x2="46" y2="52" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FF8E7B" />
              <stop offset="1" stopColor="#E14B4B" />
            </linearGradient>
          </defs>
        </svg>
      );
    case 'skin-care':
      return (
        <svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M20 12H44L40 46H24L20 12Z" fill="url(#skinBlue)" />
          <rect x="24" y="46" width="16" height="8" rx="3" fill="#2563EB" />
          <rect x="25" y="21" width="14" height="14" rx="4" fill="#FFFFFF" opacity="0.88" />
          <defs>
            <linearGradient id="skinBlue" x1="20" y1="12" x2="44" y2="46" gradientUnits="userSpaceOnUse">
              <stop stopColor="#93C5FD" />
              <stop offset="1" stopColor="#3B82F6" />
            </linearGradient>
          </defs>
        </svg>
      );
    case 'heart-care':
      return (
        <svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M32 52C32 52 11 39 11 23.5C11 16.6 16.4 11 23 11C27.2 11 30.2 13.1 32 16C33.8 13.1 36.8 11 41 11C47.6 11 53 16.6 53 23.5C53 39 32 52 32 52Z" fill="url(#heartRed)" />
          <path d="M16 31H24L27 24L31 38L35 28L38 31H48" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <defs>
            <linearGradient id="heartRed" x1="11" y1="11" x2="53" y2="52" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FF5A73" />
              <stop offset="1" stopColor="#C81E3A" />
            </linearGradient>
          </defs>
        </svg>
      );
    default:
      return (
        <svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <g transform="rotate(-30 32 32)">
            <rect x="12" y="18" width="40" height="28" rx="5" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="1.5" />
            <circle cx="22" cy="26" r="4.5" fill="#60A5FA" />
            <circle cx="32" cy="26" r="4.5" fill="#60A5FA" />
            <circle cx="42" cy="26" r="4.5" fill="#60A5FA" />
            <circle cx="22" cy="38" r="4.5" fill="#3B82F6" />
            <circle cx="32" cy="38" r="4.5" fill="#3B82F6" />
            <circle cx="42" cy="38" r="4.5" fill="#3B82F6" />
          </g>
        </svg>
      );
  }
}
