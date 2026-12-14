// Векторные иконки наград за вход: патроны, припасы, спички, аптечка, пистолет.
// Рисуются в палитре интерфейса (латунь, рыжий ржавый металл), не зависят от загрузки картинок.

const GOLD = '#e0bd5c';
const GOLD_DEEP = '#a8792f';
const STEEL = '#c8c4b8';
const STEEL_DEEP = '#6f6a5e';
const RUST = '#c0613a';
const BONE = '#e9dfc8';
const BANDAGE = '#f0e6cf';

type IconProps = { size?: number };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 48 48',
  'aria-hidden': true as const,
  focusable: 'false' as const,
  style: { display: 'block' as const },
});

export const BulletsIcon = ({ size = 40 }: IconProps) => (
  <svg {...base(size)}>
    <defs>
      <linearGradient id="rl-bullet-case" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor={GOLD_DEEP} />
        <stop offset="0.45" stopColor={GOLD} />
        <stop offset="1" stopColor="#8a6224" />
      </linearGradient>
    </defs>
    {[14, 24, 34].map((x, i) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <path d="M-4.6 20.5h9.2v15.2a2 2 0 0 1-2 2h-5.2a2 2 0 0 1-2-2z" fill="url(#rl-bullet-case)" stroke="#4a3410" strokeWidth="1.2" />
        <path d="M-4.6 20.5c0-6.4 1.4-10.6 4.6-14.6 3.2 4 4.6 8.2 4.6 14.6z" fill={i === 1 ? GOLD : STEEL} stroke="#4a3410" strokeWidth="1.2" />
        <rect x="-4.6" y="24.4" width="9.2" height="2" fill="#4a3410" opacity="0.55" />
      </g>
    ))}
  </svg>
);

export const SuppliesIcon = ({ size = 40 }: IconProps) => (
  <svg {...base(size)}>
    <defs>
      <linearGradient id="rl-can" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#8d8a7c" />
        <stop offset="0.5" stopColor={STEEL} />
        <stop offset="1" stopColor={STEEL_DEEP} />
      </linearGradient>
    </defs>
    <path d="M14 12h20l-2 26a3 3 0 0 1-3 2.8H19a3 3 0 0 1-3-2.8z" fill="url(#rl-can)" stroke="#3a352c" strokeWidth="1.4" />
    <path d="M14 12h20l-1 7H15z" fill="#7d786a" stroke="#3a352c" strokeWidth="1.4" />
    <path d="M15.5 19h17l-1.4 18.4a1.6 1.6 0 0 1-1.6 1.5H18.5a1.6 1.6 0 0 1-1.6-1.5z" fill={RUST} opacity="0.82" />
    <path d="M21 26.5h6v3h-6z" fill={BONE} opacity="0.9" />
    <path d="M24 23.5v9" stroke="#3a352c" strokeWidth="1.6" opacity="0.7" />
  </svg>
);

export const MatchesIcon = ({ size = 40 }: IconProps) => (
  <svg {...base(size)}>
    <defs>
      <linearGradient id="rl-flame" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stopColor="#ff7a1e" />
        <stop offset="0.6" stopColor="#ffb347" />
        <stop offset="1" stopColor="#ffe9a8" />
      </linearGradient>
    </defs>
    <path d="M24 6c5.2 5.4 8 9.6 8 13.6A8 8 0 0 1 16 19.6C16 15.6 18.8 11.4 24 6z" fill="url(#rl-flame)" stroke="#8a3d0e" strokeWidth="1.2" />
    <path d="M24 13.5c2.6 2.8 4 5 4 7a4 4 0 0 1-8 0c0-2 1.4-4.2 4-7z" fill="#fff0bf" opacity="0.85" />
    <rect x="21.6" y="27" width="4.8" height="16" rx="1.6" fill="#d8c49a" stroke="#5a4425" strokeWidth="1.2" />
    <path d="M22.6 32h2.8M22.2 37h3.6" stroke="#8a6a3a" strokeWidth="1.2" opacity="0.7" />
  </svg>
);

export const MedkitIcon = ({ size = 40 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="8" y="14" width="32" height="24" rx="3.5" fill={BANDAGE} stroke="#5c5343" strokeWidth="1.5" />
    <path d="M8 20h32" stroke="#5c5343" strokeWidth="1.2" opacity="0.55" />
    <path d="M18 8h12a2 2 0 0 1 2 2v4H16V10a2 2 0 0 1 2-2z" fill="#b3ab95" stroke="#5c5343" strokeWidth="1.4" />
    <path d="M21 21.5h6v4h4v6h-4v4h-6v-4h-4v-6h4z" fill="#b23b2e" stroke="#6d1d14" strokeWidth="1" />
  </svg>
);

export const PistolIcon = ({ size = 40 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M7 16h25l6 4v5H22l-2 4H13l-1-4H7z" fill={STEEL} stroke="#3a352c" strokeWidth="1.4" />
    <path d="M15 28h8l-3 13a2 2 0 0 1-2 1.8h-4.4a2 2 0 0 1-2-2.3z" fill="#8a5a34" stroke="#3a2a1a" strokeWidth="1.4" />
    <path d="M20 28.5c1.5 3 1.8 5.4 1 8" stroke="#3a2a1a" strokeWidth="1.6" fill="none" opacity="0.75" />
    <rect x="30" y="19" width="8" height="2.4" fill="#3a352c" opacity="0.55" />
  </svg>
);

export const LockedIcon = ({ size = 40 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M17 21v-4a7 7 0 0 1 14 0v4" fill="none" stroke="#7a6b52" strokeWidth="3" />
    <rect x="12" y="21" width="24" height="19" rx="3" fill="#4a4136" stroke="#8a7a5d" strokeWidth="1.6" />
    <circle cx="24" cy="30" r="2.6" fill="#c9b68c" />
    <path d="M23 31.6h2v4h-2z" fill="#c9b68c" />
  </svg>
);
