export type UserRole =
  | 'OWNER'
  | 'ADMIN'
  | 'CANDIDATE'
  | 'EMPLOYER'
  | 'FREELANCER'
  | 'CLIENT';

export type PublicRegisterRole = 'CANDIDATE' | 'EMPLOYER' | 'FREELANCER' | 'CLIENT';

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  countryCode?: string | null;
  roleCode: UserRole;
  delegatedPermissions: string[];
  delegatedScope: {
    portals: string[];
    countries: string[];
  };
  isEmailVerified: boolean;
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  version?: number;
}

export interface AuthResponse {
  success: boolean;
  data: {
    user: SafeUser;
    accessToken: string;
  };
}

export interface MessageResponse {
  success: boolean;
  data: {
    message: string;
  };
}
