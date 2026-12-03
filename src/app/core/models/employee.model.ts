export interface EmployeeUser {
  id: number;
  username: string;
  email: string;
  profilePictureUrl?: string | null;
}

export interface Employee {
  id: number;
  userId?: number | null;
  firstName?: string | null;
  lastName?: string | null;
  dni?: string | null;
  age?: number | null;
  birthDate?: string | null;
  jobPositionId?: number | null;
  jobPositionName?: string | null;
  areaId?: number | null;
  areaName?: string | null;
  hireDate?: string | null;
  contractTypeId?: number | null;
  contractTypeName?: string | null;
  statusId: number;
  companyId: number;
  isActive: boolean;
  pictureUrl?: string | null;
  username?: string | null;
  email?: string | null;
  userIsActive?: boolean | null;
  systemRoleName?: string | null;
  user?: EmployeeUser | null;
}

export interface EmployeeUpdate {
  userId?: number | null;
  firstName: string;
  lastName: string;
  dni: string | null;
  age: number | null;
  birthDate: string | null;
  jobPositionId: number | null;
  jobPositionName: string | null;
  areaId: number | null;
  areaName: string | null;
  hireDate: string | null;
  contractTypeId: number | null;
  contractTypeName: string | null;
  statusId: number;
  isActive: boolean;
}
