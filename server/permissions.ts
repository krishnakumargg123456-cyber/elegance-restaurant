import type { NextFunction, Response } from 'express';
import crypto from 'node:crypto';
import { db } from './db.ts';
import type { AuthedRequest } from './authRoutes.ts';

export const MANAGER_MODULES = [
  'overview',
  'orders',
  'tables',
  'reservations',
  'requests',
  'waiters',
  'kitchen',
  'service-perf',
  'staff',
  'attendance',
  'staff-perf',
  'tasks',
  'pos',
  'inventory',
  'suppliers',
  'reports',
  'notifications',
  'announcements',
  'messages',
  'profile',
  'activity',
  'support',
] as const;

export type ManagerModuleId = (typeof MANAGER_MODULES)[number];
export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'manage';

export type ModulePermissions = Partial<Record<PermissionAction, boolean>>;
export type PermissionMatrix = Record<ManagerModuleId, ModulePermissions>;

export interface ManagerPolicy {
  membershipId: string;
  restaurantId: string;
  userId: string;
  role: string;
  isOwner: boolean;
  assignedBranchIds: string[];
  allBranchIds: string[];
  permissions: PermissionMatrix;
  financialAccess: boolean;
  refundLimitPaise: number;
  discountLimitBps: number;
  maxPoLimitPaise: number;
  workHoursStart: string | null;
  workHoursEnd: string | null;
  allowedDays: string[];
  canCreateStaff: boolean;
  canEditStaff: boolean;
  canCreateAnnouncements: boolean;
  timezone: string;
  notes: string | null;
}

export interface ManagerAuthedRequest extends AuthedRequest {
  managerPolicy?: ManagerPolicy;
}

export const MODULE_CAPABILITIES: Record<ManagerModuleId, { label: string; group: string; actions: PermissionAction[] }> = {
  overview: { label: 'Overview', group: 'OPERATIONS', actions: ['view'] },
  orders: { label: 'Live Orders', group: 'OPERATIONS', actions: ['view', 'edit', 'delete', 'approve'] },
  tables: { label: 'Floor & Table Management', group: 'OPERATIONS', actions: ['view', 'edit', 'manage'] },
  reservations: { label: 'Reservations', group: 'OPERATIONS', actions: ['view', 'create', 'edit', 'delete'] },
  requests: { label: 'Customer Requests', group: 'OPERATIONS', actions: ['view', 'edit', 'manage'] },
  waiters: { label: 'Waiter Management', group: 'OPERATIONS', actions: ['view', 'edit', 'manage'] },
  kitchen: { label: 'Kitchen Monitoring', group: 'OPERATIONS', actions: ['view', 'edit'] },
  'service-perf': { label: 'Service Performance', group: 'OPERATIONS', actions: ['view', 'export'] },
  staff: { label: 'Staff Directory', group: 'TEAM MANAGEMENT', actions: ['view', 'create', 'edit', 'delete', 'manage'] },
  attendance: { label: 'Shifts & Attendance', group: 'TEAM MANAGEMENT', actions: ['view', 'create', 'edit'] },
  'staff-perf': { label: 'Staff Performance', group: 'TEAM MANAGEMENT', actions: ['view'] },
  tasks: { label: 'Staff Task Management', group: 'TEAM MANAGEMENT', actions: ['view', 'create', 'edit', 'delete'] },
  pos: { label: 'POS Supervision', group: 'BUSINESS OPERATIONS', actions: ['view', 'create', 'edit', 'approve'] },
  inventory: { label: 'Inventory Overview', group: 'BUSINESS OPERATIONS', actions: ['view', 'edit'] },
  suppliers: { label: 'Supplier & Purchase Overview', group: 'BUSINESS OPERATIONS', actions: ['view', 'create', 'approve'] },
  reports: { label: 'Operational Reports', group: 'BUSINESS OPERATIONS', actions: ['view', 'export'] },
  notifications: { label: 'Notifications', group: 'COMMUNICATION', actions: ['view', 'edit'] },
  announcements: { label: 'Announcements', group: 'COMMUNICATION', actions: ['view', 'create'] },
  messages: { label: 'Internal Team Messages', group: 'COMMUNICATION', actions: ['view', 'create'] },
  profile: { label: 'My Profile', group: 'ACCOUNT', actions: ['view', 'edit'] },
  activity: { label: 'My Activity', group: 'ACCOUNT', actions: ['view'] },
  support: { label: 'Help & Support', group: 'ACCOUNT', actions: ['view', 'create'] },
};

export function createFullPermissions(): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  for (const mod of MANAGER_MODULES) {
    const perms: ModulePermissions = {};
    for (const act of MODULE_CAPABILITIES[mod].actions) {
      perms[act] = true;
    }
    matrix[mod] = perms;
  }
  return matrix;
}

export function createDefaultRestrictedManagerPermissions(): PermissionMatrix {
  return {
    overview: { view: true },
    orders: { view: true, edit: true, delete: false, approve: false },
    tables: { view: true, edit: true, manage: false },
    reservations: { view: true, create: true, edit: true, delete: false },
    requests: { view: true, edit: true, manage: true },
    waiters: { view: true, edit: true, manage: true },
    kitchen: { view: true, edit: true },
    'service-perf': { view: true, export: false },
    staff: { view: true, create: false, edit: false, delete: false, manage: false },
    attendance: { view: true, create: true, edit: true },
    'staff-perf': { view: true },
    tasks: { view: true, create: true, edit: true, delete: false },
    pos: { view: true, create: false, edit: false, approve: false },
    inventory: { view: true, edit: true },
    suppliers: { view: true, create: false, approve: false },
    reports: { view: true, export: false },
    notifications: { view: true, edit: true },
    announcements: { view: true, create: false },
    messages: { view: true, create: true },
    profile: { view: true, edit: true },
    activity: { view: true },
    support: { view: true, create: true },
  };
}

export function sanitizePermissionMatrix(raw: unknown): PermissionMatrix {
  const base = {} as PermissionMatrix;
  const src = raw && typeof raw === 'object' ? (raw as Record<string, Record<string, unknown>>) : {};
  for (const mod of MANAGER_MODULES) {
    const allowedActions = MODULE_CAPABILITIES[mod].actions;
    const modSrc = src[mod] && typeof src[mod] === 'object' ? src[mod] : {};
    const clean: ModulePermissions = {};
    for (const act of allowedActions) {
      clean[act] = Boolean(modSrc[act]);
    }
    base[mod] = clean;
  }
  return base;
}

export function resolveEffectiveManagerPolicy(restaurantId: string, userId: string): ManagerPolicy | null {
  const member = db
    .prepare(
      `SELECT rm.id, rm.role, rm.branch_ids_json, rm.status, r.timezone
       FROM restaurant_members rm
       JOIN restaurants r ON r.id = rm.restaurant_id
       WHERE rm.restaurant_id = ? AND rm.user_id = ? AND rm.status = 'ACTIVE' AND r.deleted_at IS NULL`
    )
    .get(restaurantId, userId) as
    | { id: string; role: string; branch_ids_json: string; status: string; timezone: string }
    | undefined;

  if (!member || !['OWNER', 'MANAGER'].includes(member.role)) {
    return null;
  }

  const branchRows = db
    .prepare(`SELECT id FROM branches WHERE restaurant_id = ? ORDER BY is_primary DESC, created_at ASC`)
    .all(restaurantId) as Array<{ id: string }>;
  const allBranchIds = branchRows.map((b) => b.id);

  if (member.role === 'OWNER') {
    return {
      membershipId: member.id,
      restaurantId,
      userId,
      role: 'OWNER',
      isOwner: true,
      assignedBranchIds: allBranchIds,
      allBranchIds,
      permissions: createFullPermissions(),
      financialAccess: true,
      refundLimitPaise: 100_000_000,
      discountLimitBps: 10000,
      maxPoLimitPaise: 100_000_000,
      workHoursStart: null,
      workHoursEnd: null,
      allowedDays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
      canCreateStaff: true,
      canEditStaff: true,
      canCreateAnnouncements: true,
      timezone: member.timezone || 'Asia/Kolkata',
      notes: null,
    };
  }

  let parsedBranches: string[] = [];
  try {
    parsedBranches = JSON.parse(member.branch_ids_json || '[]') as string[];
  } catch {
    parsedBranches = [];
  }
  const assignedBranchIds = parsedBranches.filter((id) => allBranchIds.includes(id));

  const permRow = db
    .prepare(`SELECT * FROM manager_permissions WHERE membership_id = ? AND restaurant_id = ?`)
    .get(member.id, restaurantId) as Record<string, unknown> | undefined;

  if (!permRow) {
    const defaults = createDefaultRestrictedManagerPermissions();
    return {
      membershipId: member.id,
      restaurantId,
      userId,
      role: 'MANAGER',
      isOwner: false,
      assignedBranchIds,
      allBranchIds,
      permissions: defaults,
      financialAccess: false,
      refundLimitPaise: 0,
      discountLimitBps: 0,
      maxPoLimitPaise: 0,
      workHoursStart: null,
      workHoursEnd: null,
      allowedDays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
      canCreateStaff: false,
      canEditStaff: false,
      canCreateAnnouncements: false,
      timezone: member.timezone || 'Asia/Kolkata',
      notes: null,
    };
  }

  let rawMatrix: unknown = {};
  try {
    rawMatrix = JSON.parse(String(permRow.permissions_json || '{}'));
  } catch {
    rawMatrix = {};
  }
  const matrix = sanitizePermissionMatrix(rawMatrix);
  // Ensure profile/activity/support remain sane if row partially edited, while still honoring explicit false if Owner disabled them
  let allowedDays: string[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  try {
    const parsedDays = JSON.parse(String(permRow.allowed_days_json || '[]')) as string[];
    if (Array.isArray(parsedDays) && parsedDays.length > 0) {
      allowedDays = parsedDays;
    }
  } catch {
    // keep default
  }

  return {
    membershipId: member.id,
    restaurantId,
    userId,
    role: 'MANAGER',
    isOwner: false,
    assignedBranchIds,
    allBranchIds,
    permissions: matrix,
    financialAccess: Boolean(permRow.financial_access),
    refundLimitPaise: Number(permRow.refund_limit_paise || 0),
    discountLimitBps: Number(permRow.discount_limit_bps || 0),
    maxPoLimitPaise: Number(permRow.max_po_limit_paise || 0),
    workHoursStart: permRow.work_hours_start ? String(permRow.work_hours_start) : null,
    workHoursEnd: permRow.work_hours_end ? String(permRow.work_hours_end) : null,
    allowedDays,
    canCreateStaff: Boolean(permRow.can_create_staff) || Boolean(matrix.staff?.create),
    canEditStaff: Boolean(permRow.can_edit_staff) || Boolean(matrix.staff?.edit),
    canCreateAnnouncements: Boolean(permRow.can_create_announcements) || Boolean(matrix.announcements?.create),
    timezone: member.timezone || 'Asia/Kolkata',
    notes: permRow.notes ? String(permRow.notes) : null,
  };
}

const WEEKDAY_MAP: Record<string, string> = {
  Mon: 'MON',
  Tue: 'TUE',
  Wed: 'WED',
  Thu: 'THU',
  Fri: 'FRI',
  Sat: 'SAT',
  Sun: 'SUN',
};

function toMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function checkManagerWorkingHours(policy: ManagerPolicy, nowDate = new Date()): { allowed: boolean; reason?: string } {
  if (policy.isOwner) return { allowed: true };

  const tz = policy.timezone || 'Asia/Kolkata';
  let weekday = 'MON';
  let currentMinutes = 0;

  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(nowDate);
    const wdPart = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
    const hrPart = Number(parts.find((p) => p.type === 'hour')?.value || '0');
    const minPart = Number(parts.find((p) => p.type === 'minute')?.value || '0');
    weekday = WEEKDAY_MAP[wdPart] || wdPart.slice(0, 3).toUpperCase();
    currentMinutes = (hrPart === 24 ? 0 : hrPart) * 60 + minPart;
  } catch {
    const dayIdx = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][nowDate.getDay()];
    weekday = dayIdx || 'MON';
    currentMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  }

  if (policy.allowedDays.length > 0 && !policy.allowedDays.includes(weekday)) {
    return {
      allowed: false,
      reason: `Access restricted on ${weekday}. Assigned schedule days: ${policy.allowedDays.join(', ')}.`,
    };
  }

  if (policy.workHoursStart && policy.workHoursEnd) {
    const startMin = toMinutes(policy.workHoursStart);
    const endMin = toMinutes(policy.workHoursEnd);
    if (startMin !== null && endMin !== null) {
      const inside =
        startMin <= endMin
          ? currentMinutes >= startMin && currentMinutes <= endMin
          : currentMinutes >= startMin || currentMinutes <= endMin;
      if (!inside) {
        return {
          allowed: false,
          reason: `Access restricted outside Owner-assigned shift hours (${policy.workHoursStart} – ${policy.workHoursEnd} ${tz}).`,
        };
      }
    }
  }

  return { allowed: true };
}

export function hasModuleAction(policy: ManagerPolicy, mod: ManagerModuleId, action: PermissionAction = 'view'): boolean {
  if (policy.isOwner) return true;
  return Boolean(policy.permissions?.[mod]?.[action]);
}

export function resolveEffectiveBranchIds(policy: ManagerPolicy, requestedBranchId?: string | null): { ok: boolean; branchIds: string[]; error?: string } {
  if (policy.assignedBranchIds.length === 0) {
    return {
      ok: false,
      branchIds: [],
      error: 'No restaurant branch is assigned to your Manager account. Contact the Restaurant Owner.',
    };
  }
  const reqId = requestedBranchId && requestedBranchId !== 'ALL' ? requestedBranchId.trim() : '';
  if (!reqId) {
    return { ok: true, branchIds: policy.assignedBranchIds };
  }
  if (!policy.assignedBranchIds.includes(reqId)) {
    return {
      ok: false,
      branchIds: [],
      error: 'Branch access denied: you are not assigned to this restaurant branch.',
    };
  }
  return { ok: true, branchIds: [reqId] };
}

export function recordManagerAudit(params: {
  restaurantId: string;
  actorUserId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: unknown;
  result?: 'SUCCESS' | 'DENIED';
  reason?: string | null;
}): void {
  try {
    db.prepare(
      `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, result, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `aud_${crypto.randomBytes(6).toString('hex')}`,
      params.restaurantId,
      params.actorUserId,
      params.actorRole,
      params.action,
      params.targetType,
      params.targetId || null,
      params.metadata ? JSON.stringify(params.metadata) : null,
      params.result || 'SUCCESS',
      params.reason || null
    );
  } catch {
    // non-fatal
  }
}

export function requireManagerPermission(
  moduleId: ManagerModuleId,
  action: PermissionAction = 'view',
  opts?: { requireFinancial?: boolean; skipBranchCheck?: boolean }
) {
  return (req: ManagerAuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const restId = req.params.restaurantId;
    if (!restId) {
      res.status(400).json({ error: 'Missing restaurant scope' });
      return;
    }

    const policy = resolveEffectiveManagerPolicy(restId, req.authUser.id);
    if (!policy) {
      recordManagerAudit({
        restaurantId: restId,
        actorUserId: req.authUser.id,
        actorRole: 'UNAUTHORIZED',
        action: 'CROSS_TENANT_ACCESS_DENIED',
        targetType: 'restaurant',
        targetId: restId,
        metadata: { path: req.path },
        result: 'DENIED',
      });
      res.status(403).json({ error: 'Access denied: you do not have an active Manager or Owner membership here.' });
      return;
    }

    const scheduleCheck = checkManagerWorkingHours(policy);
    if (!scheduleCheck.allowed) {
      recordManagerAudit({
        restaurantId: restId,
        actorUserId: req.authUser.id,
        actorRole: policy.role,
        action: 'OUTSIDE_WORKING_HOURS_DENIED',
        targetType: 'module',
        targetId: moduleId,
        result: 'DENIED',
        reason: scheduleCheck.reason,
      });
      res.status(403).json({ error: scheduleCheck.reason, code: 'OUTSIDE_WORKING_HOURS' });
      return;
    }

    if (!hasModuleAction(policy, moduleId, action)) {
      recordManagerAudit({
        restaurantId: restId,
        actorUserId: req.authUser.id,
        actorRole: policy.role,
        action: 'PERMISSION_DENIED',
        targetType: 'module',
        targetId: `${moduleId}.${action}`,
        result: 'DENIED',
      });
      res.status(403).json({
        error: `Access restricted by Restaurant Owner (${MODULE_CAPABILITIES[moduleId].label} · ${action}).`,
        code: 'PERMISSION_DENIED',
      });
      return;
    }

    if (opts?.requireFinancial && !policy.financialAccess) {
      recordManagerAudit({
        restaurantId: restId,
        actorUserId: req.authUser.id,
        actorRole: policy.role,
        action: 'FINANCIAL_ACCESS_DENIED',
        targetType: 'module',
        targetId: moduleId,
        result: 'DENIED',
      });
      res.status(403).json({
        error: 'Financial figures are restricted by the Restaurant Owner.',
        code: 'FINANCIAL_ACCESS_DENIED',
      });
      return;
    }

    if (!opts?.skipBranchCheck) {
      const requestedBranch =
        (typeof req.query.branchId === 'string' ? req.query.branchId : undefined) ||
        (typeof req.body?.branchId === 'string' ? req.body.branchId : undefined);
      const branchCheck = resolveEffectiveBranchIds(policy, requestedBranch);
      if (!branchCheck.ok) {
        res.status(403).json({ error: branchCheck.error, code: 'BRANCH_ACCESS_DENIED' });
        return;
      }
    }

    req.managerPolicy = policy;
    next();
  };
}
