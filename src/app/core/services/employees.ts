import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Employee, EmployeeUpdate } from '../models/employee.model';
import { API_URL } from '../config/api.config';

@Injectable({ providedIn: 'root' })
export class EmployeeService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/Employees`;

  getEmployees(includeInactive = false): Observable<Employee[]> {
    const suffix = includeInactive ? '?includeInactive=true' : '';
    return this.http.get<Employee[]>(this.url + suffix);
  }

  getEmployee(id: number, includeInactive = false): Observable<Employee> {
    const suffix = includeInactive ? '?includeInactive=true' : '';
    return this.http.get<Employee>(`${this.url}/${id}${suffix}`);
  }

  updateEmployee(id: number, input: EmployeeUpdate): Observable<void> {
    return this.http.put<void>(`${this.url}/${id}`, input);
  }

  deactivateEmployee(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
