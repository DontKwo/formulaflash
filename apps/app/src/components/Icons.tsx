import React from 'react';
import type { MasteryBucket } from '../data/progress-storage.ts';

export interface IconProps {
  size?: number;
  className?: string;
}

interface SvgBaseProps extends IconProps {
  children: React.ReactNode;
}

const StrokeSvg: React.FC<SvgBaseProps> = ({ size = 18, className = '', children }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className ? `ff-icon ${className}` : 'ff-icon'}
  >
    {children}
  </svg>
);

export const HomeIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <path d="M3 10.5L12 3l9 7.5" />
    <path d="M5 9.5V20h5v-6h4v6h5V9.5" />
  </StrokeSvg>
);

export const LayersIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <polygon points="12 3 3 8 12 13 21 8 12 3" />
    <polyline points="3 13 12 18 21 13" />
    <polyline points="3 18 12 22 21 18" />
  </StrokeSvg>
);

export const FlashcardsIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <rect x="3" y="7" width="14" height="14" rx="2.5" />
    <path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2" />
  </StrokeSvg>
);

export const LearnIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <circle cx="12" cy="12" r="9" strokeDasharray="4 3" />
    <path d="M12 7v5l3 2" />
  </StrokeSvg>
);

export const WriteIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </StrokeSvg>
);

export const ProgressIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <line x1="6" y1="20" x2="6" y2="14" />
    <line x1="12" y1="20" x2="12" y2="8" />
    <line x1="18" y1="20" x2="18" y2="4" />
  </StrokeSvg>
);

export const SearchIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <circle cx="11" cy="11" r="7" />
    <line x1="20" y1="20" x2="16.2" y2="16.2" />
  </StrokeSvg>
);

export const PlusIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </StrokeSvg>
);

export const ShuffleIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <polyline points="16 3 21 3 21 8" />
    <line x1="4" y1="20" x2="21" y2="3" />
    <polyline points="21 16 21 21 16 21" />
    <line x1="15" y1="15" x2="21" y2="21" />
    <line x1="4" y1="4" x2="9" y2="9" />
  </StrokeSvg>
);

export const RefreshIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.5 15a9 9 0 1 1-2.2-9.5L23 10" />
  </StrokeSvg>
);

export interface StarIconProps extends IconProps {
  filled?: boolean;
}

export const StarIcon: React.FC<StarIconProps> = ({ filled = false, size = 18, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className ? `ff-icon ${className}` : 'ff-icon'}
  >
    <polygon points="12 2 15.1 8.3 22 9.3 17 14.2 18.2 21 12 17.8 5.8 21 7 14.2 2 9.3 8.9 8.3 12 2" />
  </svg>
);

export const EditIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4Z" />
  </StrokeSvg>
);

export const TrashIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </StrokeSvg>
);

export const BookOpenIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2Z" />
    <path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8Z" />
  </StrokeSvg>
);

export const FilePdfIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="8" y1="13" x2="16" y2="13" />
    <line x1="8" y1="17" x2="13" y2="17" />
  </StrokeSvg>
);

export const UploadIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </StrokeSvg>
);

export const SettingsIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" />
  </StrokeSvg>
);

export const SunIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <circle cx="12" cy="12" r="4" />
    <line x1="12" y1="2" x2="12" y2="5" />
    <line x1="12" y1="19" x2="12" y2="22" />
    <line x1="4.9" y1="4.9" x2="7" y2="7" />
    <line x1="17" y1="17" x2="19.1" y2="19.1" />
    <line x1="2" y1="12" x2="5" y2="12" />
    <line x1="19" y1="12" x2="22" y2="12" />
    <line x1="4.9" y1="19.1" x2="7" y2="17" />
    <line x1="17" y1="7" x2="19.1" y2="4.9" />
  </StrokeSvg>
);

export const MoonIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
  </StrokeSvg>
);

export const CloseIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </StrokeSvg>
);

export const ChevronLeftIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <polyline points="15 18 9 12 15 6" />
  </StrokeSvg>
);

export const ChevronRightIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <polyline points="9 18 15 12 9 6" />
  </StrokeSvg>
);

export const ArrowLeftIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </StrokeSvg>
);

export const CheckIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <polyline points="20 6 9 17 4 12" />
  </StrokeSvg>
);

export const CheckCircleIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <circle cx="12" cy="12" r="9" />
    <polyline points="8.5 12.5 11 15 15.5 9.5" />
  </StrokeSvg>
);

export const XCircleIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <circle cx="12" cy="12" r="9" />
    <line x1="15" y1="9" x2="9" y2="15" />
    <line x1="9" y1="9" x2="15" y2="15" />
  </StrokeSvg>
);

export const LightbulbIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <path d="M9 18h6" />
    <path d="M10 21h4" />
    <path d="M12 3a6 6 0 0 0-3.5 10.9c.7.5 1.2 1.3 1.3 2.1h4.4c.1-.8.6-1.6 1.3-2.1A6 6 0 0 0 12 3Z" />
  </StrokeSvg>
);

export const ExpandIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </StrokeSvg>
);

export const SidebarIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <line x1="9" y1="4" x2="9" y2="20" />
  </StrokeSvg>
);

export const FlameIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <path d="M12 3c1.5 3 5 5.2 5 9a5 5 0 1 1-10 0c0-2.1 1-4.1 2.2-5.4.5 1.2 1.3 2 2.3 2.4-.5-2-.3-4 .5-6Z" />
  </StrokeSvg>
);

export const FilterIcon: React.FC<IconProps> = (props) => (
  <StrokeSvg {...props}>
    <polygon points="3 4 21 4 14 13 14 19 10 21 10 13 3 4" />
  </StrokeSvg>
);

export interface MasteryRingIconProps {
  bucket: MasteryBucket;
  size?: number;
}

const BUCKET_COLOR_MAP: Record<MasteryBucket, string> = {
  new: 'var(--stage-new-ring)',
  learning: 'var(--stage-learning-ring)',
  almost: 'var(--stage-almost-ring)',
  mastered: 'var(--stage-mastered-ring)',
};

const BUCKET_ARC_PCT: Record<MasteryBucket, number> = {
  new: 0,
  learning: 35,
  almost: 70,
  mastered: 100,
};

// Render Knowt-style circular progress ring for a mastery stage.
export const MasteryRingIcon: React.FC<MasteryRingIconProps> = ({ bucket, size = 16 }) => {
  const color = BUCKET_COLOR_MAP[bucket];
  const r = 6;
  const circ = 2 * Math.PI * r;
  const fillPct = BUCKET_ARC_PCT[bucket];
  const dashOffset = circ - (circ * fillPct) / 100;

  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle
        cx="9"
        cy="9"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        opacity={bucket === 'new' ? 0.85 : 0.25}
      />
      {fillPct > 0 && (
        <circle
          cx="9"
          cy="9"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2.4"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform="rotate(-90 9 9)"
        />
      )}
    </svg>
  );
};
