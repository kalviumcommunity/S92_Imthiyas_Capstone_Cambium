export type NormalizedUserRole =
  | "SuperAdmin"
  | "UniversityLeadership"
  | "R&DDirector"
  | "FinanceOfficer"
  | "DepartmentHead"
  | "PI"
  | "Researcher"
  | "Fellow"
  | "ComplianceOfficer"
  | "ExternalReviewer";

const ROLE_ALIASES: Record<string, NormalizedUserRole> = {
  superadmin: "SuperAdmin",
  super_admin: "SuperAdmin",
  universityleadership: "UniversityLeadership",
  university_leadership: "UniversityLeadership",
  rddirector: "R&DDirector",
  "r&ddirector": "R&DDirector",
  rd_director: "R&DDirector",
  financeofficer: "FinanceOfficer",
  finance_officer: "FinanceOfficer",
  departmenthead: "DepartmentHead",
  department_head: "DepartmentHead",
  pi: "PI",
  researcher: "Researcher",
  fellow: "Fellow",
  complianceofficer: "ComplianceOfficer",
  compliance_officer: "ComplianceOfficer",
  externalreviewer: "ExternalReviewer",
  external_reviewer: "ExternalReviewer",
};

export function normalizeClientRole(rawRole?: string | null): NormalizedUserRole {
  if (!rawRole) return "Researcher";
  const key = String(rawRole).trim().toLowerCase();
  return ROLE_ALIASES[key] || "Researcher";
}

export function extractRoleFromJwt(token?: string | null): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload?.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

const ROUTE_ALLOWED_ROLES: Record<string, NormalizedUserRole[]> = {
  "/observability": ["SuperAdmin"],
  "/audit": ["SuperAdmin", "ComplianceOfficer", "UniversityLeadership"],
  "/compliance": [
    "SuperAdmin",
    "ComplianceOfficer",
    "UniversityLeadership",
    "R&DDirector",
    "DepartmentHead",
    "PI",
  ],
  "/grants": [
    "SuperAdmin",
    "UniversityLeadership",
    "R&DDirector",
    "FinanceOfficer",
    "DepartmentHead",
    "PI",
  ],
  "/peer-review": [
    "SuperAdmin",
    "UniversityLeadership",
    "R&DDirector",
    "DepartmentHead",
    "ExternalReviewer",
    "PI",
  ],
};

/**
 * Checks whether an authenticated role is permitted to access a protected route.
 * Unlisted routes under (protected)/* remain available to all authenticated active scholars.
 */
export function canAccessRoute(rawRole: string | null | undefined, pathname: string): boolean {
  const normalizedPath = "/" + String(pathname || "").replace(/^\/+/, "").split("?")[0];
  const matchedPrefix = Object.keys(ROUTE_ALLOWED_ROLES).find(
    (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`),
  );
  if (!matchedPrefix) return true;

  const role = normalizeClientRole(rawRole);
  return ROUTE_ALLOWED_ROLES[matchedPrefix].includes(role);
}

export function filterNavItemsByRole<T extends { href: string }>(
  items: T[],
  rawRole?: string | null,
): T[] {
  return items.filter((item) => canAccessRoute(rawRole, item.href));
}
