import { normalizeMcpServerName } from "./namespace.js";
import {
  normalizePrincipalIdForPath,
  normalizePrincipalType,
  normalizeTenantIdForPath,
  resolveTenantPrincipalScope
} from "./scope.js";

export function getAgentCredentialPath(mcpServerName, scope, credentialRef) {
  const reference = String(credentialRef ?? "").trim();
  const segments = reference.split("/");
  if (
    !reference ||
    reference.startsWith("/") ||
    segments.some((segment) => !segment || segment === "." || segment === "..") ||
    !/^[a-zA-Z0-9._/-]+$/.test(reference)
  ) {
    throw Object.assign(new Error("credentialRef must be a safe relative Vault path"), { status: 400 });
  }
  const resolved = resolveTenantPrincipalScope(scope);
  const principalType = normalizePrincipalType(resolved.principalType);
  const principalId = normalizePrincipalIdForPath(resolved.principalId);
  const tenantId = normalizeTenantIdForPath(resolved.tenantId);
  return `${normalizeMcpServerName(mcpServerName)}/tenants/${tenantId}/${principalType}s/${principalId}/agent/credentials/${reference}`;
}
