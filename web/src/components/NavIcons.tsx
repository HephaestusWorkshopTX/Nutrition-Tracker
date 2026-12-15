type IconProps = { className?: string };

const stroke = {
  fill: 'none' as const,
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/** Dashboard / Today */
export function IconHome({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        {...stroke}
        d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z"
      />
    </svg>
  );
}

/** @deprecated use IconHome */
export const IconToday = IconHome;

/** Log / journal — a notebook with written lines */
export function IconLog({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M6 3.5h12a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5Z" />
      <path {...stroke} d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" />
    </svg>
  );
}

/** Shopping list — a cart */
export function IconShop({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M3.5 5h2.2l2.3 11a1 1 0 0 0 1 .8h8.5a1 1 0 0 0 1-.8L21 8.5H7" />
      <circle cx="10" cy="20" r="1.4" {...stroke} />
      <circle cx="17.5" cy="20" r="1.4" {...stroke} />
    </svg>
  );
}

/** Single person — "my" view toggle */
export function IconPerson({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3" {...stroke} />
      <path d="M5.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" {...stroke} />
    </svg>
  );
}

/** Group of people — family view toggle */
export function IconGroup({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="8.5" cy="9" r="2.6" {...stroke} />
      <path d="M3.5 19.5c0-3 2.2-5 5-5s5 2 5 5" {...stroke} />
      <circle cx="16.5" cy="10" r="2" {...stroke} />
      <path d="M14.5 19.5c0-2.2 1.6-3.8 3.5-3.8 1.2 0 2.2.6 2.8 1.5" {...stroke} />
    </svg>
  );
}

/** Single person — "my" view toggle */
export function IconPerson({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3" {...stroke} />
      <path d="M5.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" {...stroke} />
    </svg>
  );
}

/** Group of people — family view toggle */
export function IconGroup({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="8.5" cy="9" r="2.6" {...stroke} />
      <path d="M3.5 19.5c0-3 2.2-5 5-5s5 2 5 5" {...stroke} />
      <circle cx="16.5" cy="10" r="2" {...stroke} />
      <path d="M14.5 19.5c0-2.2 1.6-3.8 3.5-3.8 1.2 0 2.2.6 2.8 1.5" {...stroke} />
    </svg>
  );
}

/** Food library */
export function IconLibrary({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M5 19.5A2.5 2.5 0 0 1 7.5 17H20" />
      <path {...stroke} d="M7.5 3H20v18H7.5A2.5 2.5 0 0 1 5 18.5v-13A2.5 2.5 0 0 1 7.5 3Z" />
    </svg>
  );
}

export function IconPlan({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M8 2v4M16 2v4M4 9h16" />
      <path {...stroke} d="M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

export function IconFamily({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="9" r="2.5" fill="currentColor" />
      <circle cx="16" cy="10" r="2" fill="currentColor" />
      <path d="M4 18c0-2.5 2.2-4 5-4s5 1.5 5 4" {...stroke} />
      <path d="M14 17c0-1.8 1.4-3 3-3" {...stroke} />
    </svg>
  );
}

/** Settings / preferences */
export function IconSettings({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        {...stroke}
        d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
      />
      <path
        {...stroke}
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82-.33 1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82.33l.06.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82 1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
      />
    </svg>
  );
}

export function IconSignIn({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10 7V5a2 2 0 0 1 2-2h7v18h-7a2 2 0 0 1-2-2v-2" {...stroke} />
      <path d="M3 12h11m0 0-3-3m3 3-3 3" {...stroke} />
    </svg>
  );
}

/** Collapse sidebar to icons only (desktop) */
export function IconSidebarCollapse({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M9 5H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4" />
      <path {...stroke} d="M15 12H9m6 0-2-2m2 2-2 2" />
    </svg>
  );
}

/** Expand sidebar to show labels (desktop) */
export function IconSidebarExpand({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M15 5h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4" />
      <path {...stroke} d="M9 12H15m-6 0 2-2m-2 2 2 2" />
    </svg>
  );
}

/** Copy to clipboard */
export function IconCopy({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" {...stroke} />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" {...stroke} />
    </svg>
  );
}

/** Save / persist */
export function IconSave({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" {...stroke} />
      <path d="M17 21v-8H7v8M7 3v5h8" {...stroke} />
    </svg>
  );
}

/** Previous / back chevron */
export function IconChevronLeft({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M14.5 5.5 8 12l6.5 6.5" />
    </svg>
  );
}

/** Next / forward chevron */
export function IconChevronRight({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M9.5 5.5 16 12l-6.5 6.5" />
    </svg>
  );
}

/** Down chevron for expandable sections */
export function IconChevronDown({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M5.5 9.5 12 16l6.5-6.5" />
    </svg>
  );
}

export function IconTrash({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" {...stroke} />
      <path d="M6 7l1 12a1 1 0 0 0 1 .93h8a1 1 0 0 0 1-.93L18 7" {...stroke} />
      <path d="M10 11v5M14 11v5" {...stroke} />
    </svg>
  );
}
