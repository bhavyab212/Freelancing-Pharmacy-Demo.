export const ROLES = [
  'owner',
  'pharmacist',
  'cashier',
  'inventory_manager',
  'accountant',
] as const;

export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'dashboard:read',
  'inventory:read',
  'inventory:write',
  'inventory:adjust',
  'inventory:import',
  'analytics:read',
  'sales:read',
  'sales:create',
  'sales:override_price',
  'sales:restricted_approve',
  'purchases:read',
  'purchases:write',
  'purchases:receive',
  'purchases:pay',
  'expiry:read',
  'returns:create',
  'returns:approve',
  'returns:restock',
  'reports:read',
  'reports:export',
  'customers:read',
  'customers:write',
  'customers:unmask',
  'customers:export',
  'settings:read',
  'settings:write',
  'users:manage',
  'backup:manage',
  'audit:read',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: [...PERMISSIONS],
  pharmacist: [
    'dashboard:read',
    'inventory:read',
    'inventory:write',
    'inventory:adjust',
    'analytics:read',
    'sales:read',
    'sales:create',
    'sales:restricted_approve',
    'purchases:read',
    'expiry:read',
    'returns:create',
    'returns:approve',
    'returns:restock',
    'reports:read',
    'customers:read',
    'customers:write',
    'settings:read',
  ],
  cashier: [
    'dashboard:read',
    'inventory:read',
    'sales:read',
    'sales:create',
    'customers:read',
    'customers:write',
    'expiry:read',
  ],
  inventory_manager: [
    'dashboard:read',
    'inventory:read',
    'inventory:write',
    'inventory:adjust',
    'inventory:import',
    'analytics:read',
    'purchases:read',
    'purchases:write',
    'purchases:receive',
    'expiry:read',
    'returns:create',
    'reports:read',
    'settings:read',
  ],
  accountant: [
    'dashboard:read',
    'inventory:read',
    'analytics:read',
    'sales:read',
    'purchases:read',
    'purchases:pay',
    'expiry:read',
    'reports:read',
    'reports:export',
    'customers:read',
    'customers:unmask',
    'customers:export',
    'settings:read',
    'audit:read',
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '—';
  const digits = phone.replace(/\s+/g, '');
  if (digits.length < 6) return '••••••';
  const prefix = digits.startsWith('+91') ? digits.slice(0, 5) : digits.slice(0, 2);
  const suffix = digits.slice(-3);
  return `${prefix}••• ••${suffix}`;
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '—';
  const [user, domain] = email.split('@');
  if (!user || !domain) return '•••';
  return `${user.slice(0, 2)}•••@${domain}`;
}
