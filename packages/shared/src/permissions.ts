import type { UserRole } from './enums.js';

export interface AuthPermissionsDto {
  canManageOrganization: boolean;
  canManageUsers: boolean;
  canViewTeams: boolean;
  canManagePipelineStages: boolean;
  canTransferRecords: boolean;
  canManageOrgGoals: boolean;
  canManageTeamGoals: boolean;
  canViewAllAuditLogs: boolean;
}

export function getPermissionsForRole(role: UserRole): AuthPermissionsDto {
  switch (role) {
    case 'ADMIN':
      return {
        canManageOrganization: true,
        canManageUsers: true,
        canViewTeams: true,
        canManagePipelineStages: true,
        canTransferRecords: true,
        canManageOrgGoals: true,
        canManageTeamGoals: true,
        canViewAllAuditLogs: true,
      };
    case 'MANAGER':
      return {
        canManageOrganization: false,
        canManageUsers: false,
        canViewTeams: true,
        canManagePipelineStages: false,
        canTransferRecords: true,
        canManageOrgGoals: false,
        canManageTeamGoals: true,
        canViewAllAuditLogs: false,
      };
    case 'CONSULTANT':
      return {
        canManageOrganization: false,
        canManageUsers: false,
        canViewTeams: false,
        canManagePipelineStages: false,
        canTransferRecords: false,
        canManageOrgGoals: false,
        canManageTeamGoals: false,
        canViewAllAuditLogs: false,
      };
  }
}
