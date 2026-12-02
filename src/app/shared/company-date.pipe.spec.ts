import { TestBed } from '@angular/core/testing';
import { CompanyDatePipe } from './company-date.pipe';
import { CompanyRegionalSettingsService } from '../core/services/company-regional-settings';

describe('CompanyDatePipe', () => {
  let pipe: CompanyDatePipe;
  let regional: CompanyRegionalSettingsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CompanyDatePipe, CompanyRegionalSettingsService]
    });
    pipe = TestBed.inject(CompanyDatePipe);
    regional = TestBed.inject(CompanyRegionalSettingsService);
  });

  it('uses the company date pattern for calendar dates', () => {
    regional.current.set({ dateFormat: 'MM/dd/yyyy', timeZone: 'America/Lima' });
    expect(pipe.transform('2026-12-02')).toBe('12/02/2026');
  });

  it('renders instants in the company timezone and applies the company date pattern', () => {
    regional.current.set({ dateFormat: 'dd/MM/yyyy', timeZone: 'America/Lima' });
    expect(pipe.transform('2026-12-02T03:15:00Z', 'datetime')).toBe('01/12/2026 22:15');
  });

  it('preserves date-only values instead of shifting them across timezones', () => {
    regional.current.set({ dateFormat: 'dd/MM/yyyy', timeZone: 'America/Los_Angeles' });
    expect(pipe.transform('2026-12-02')).toBe('02/12/2026');
  });

  it('preserves Date objects as calendar dates when the value is not an instant', () => {
    regional.current.set({ dateFormat: 'yyyy-MM-dd', timeZone: 'America/Los_Angeles' });
    expect(pipe.transform(new Date(2026, 11, 2), 'calendar')).toBe('2026-12-02');
  });

  it('returns a dash for missing or invalid values', () => {
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform('not-a-date')).toBe('—');
  });
});
