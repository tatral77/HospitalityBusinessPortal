/**
 * Demo sign-in helpers for development. `next build` replaces NODE_ENV with
 * "production", so the accounts and password below are dropped from the files
 * visitors download. Keep every use behind these constants.
 */
export const DEMO_MODE = process.env.NODE_ENV !== 'production';

export const DEMO_PASSWORD = process.env.NODE_ENV !== 'production' ? 'Dennys2026!' : '';

/** Home page: one-click sign-in cards. */
export const DEMO_ACCOUNTS: { label: string; email: string; roleBadge: string }[] = process.env.NODE_ENV !== 'production' ? [
  {
    label: 'Owner (All Stores, >$1,000 Approval)',
    email: 'owner@lonestarhospitality.com',
    roleBadge: 'OWNER',
  },
  {
    label: 'Director of Operations (All Stores, <=$1,000)',
    email: 'dirops@lonestarhospitality.com',
    roleBadge: 'DIR_OPS',
  },
  {
    label: 'Accountant (Financials, Pay & Book Expenses)',
    email: 'accountant@lonestarhospitality.com',
    roleBadge: 'ACCOUNTANT',
  },
  {
    label: 'Dual-Store GM (#7916 Brenham & #8615 Brookshire)',
    email: 'gm.brenham@lonestarhospitality.com',
    roleBadge: 'GM (2 Stores)',
  },
  {
    label: 'GM (#7631 College Station) + MUM (#8594 Tulsa)',
    email: 'gm.collegestation@lonestarhospitality.com',
    roleBadge: 'GM + MUM',
  },
  {
    label: 'Single-Store GM (#9318 Lake Charles, LA)',
    email: 'gm.lakecharles@lonestarhospitality.com',
    roleBadge: 'GM (1 Store)',
  },
  {
    label: 'Shift Manager (#7916 Brenham)',
    email: 'shift.brenham@lonestarhospitality.com',
    roleBadge: 'SHIFT_MGR',
  },
] : [];

/** Portal header: switch role. */
export const QUICK_SWITCH_USERS: { label: string; email: string }[] = process.env.NODE_ENV !== 'production' ? [
  { label: 'Owner (Shahzad)', email: 'owner@lonestarhospitality.com' },
  { label: 'Dir of Ops (Tariq)', email: 'dirops@lonestarhospitality.com' },
  { label: 'Accountant (Elena)', email: 'accountant@lonestarhospitality.com' },
  { label: 'Dual-Store GM (Carlos #7916/#8615)', email: 'gm.brenham@lonestarhospitality.com' },
  { label: 'GM+MUM (Angela #7631/#8594)', email: 'gm.collegestation@lonestarhospitality.com' },
  { label: 'GM Lake Charles (Renee #9318)', email: 'gm.lakecharles@lonestarhospitality.com' },
  { label: 'Shift Mgr (David #7916)', email: 'shift.brenham@lonestarhospitality.com' },
] : [];
