import { Pipe, PipeTransform, inject } from '@angular/core';
import { CompanyRegionalSettingsService } from '../core/services/company-regional-settings';

type CompanyDateMode = 'date' | 'datetime' | 'calendar';

interface DateParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
  monthShort: string;
  monthLong: string;
  weekdayShort: string;
  weekdayLong: string;
  dayPeriod: string;
}

/**
 * Presenta fechas con los criterios regionales de la empresa.
 * Los valores ISO date-only se conservan como fechas de calendario y no sufren
 * conversiones de zona horaria. Los instantes se muestran en la zona empresarial.
 */
@Pipe({ name: 'companyDate', standalone: true, pure: false })
export class CompanyDatePipe implements PipeTransform {
  private readonly regionalSettings = inject(CompanyRegionalSettingsService);
  private lastKey = '';
  private lastResult = '—';

  transform(
    value: Date | string | number | null | undefined,
    mode: CompanyDateMode = 'date'
  ): string {
    if (value === null || value === undefined || value === '') return '—';

    const configuration = this.regionalSettings.current();
    const dateOnly = typeof value === 'string'
      ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
      : null;
    const date = dateOnly
      ? new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 12))
      : mode === 'calendar' && value instanceof Date
        ? new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate(), 12))
        : value instanceof Date
          ? value
          : new Date(value);

    if (Number.isNaN(date.getTime())) return '—';

    const timeZone = dateOnly || mode === 'calendar' ? 'UTC' : configuration.timeZone;
    const pattern = mode === 'datetime'
      ? `${configuration.dateFormat} HH:mm`
      : configuration.dateFormat;
    const valueKey = value instanceof Date ? String(value.getTime()) : String(value);
    const key = `${valueKey}| ${mode}| ${pattern}| ${timeZone ?? ''}`;
    if (key === this.lastKey) return this.lastResult;

    try {
      const parts = this.getParts(date, timeZone);
      this.lastResult = this.applyPattern(pattern, parts);
    } catch {
      this.lastResult = '—';
    }
    this.lastKey = key;
    return this.lastResult;
  }

  private getParts(date: Date, timeZone: string | null): DateParts {
    const options: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    };
    if (timeZone) options.timeZone = timeZone;

    const formatter = new Intl.DateTimeFormat('es-PE', options);
    const values = new Map(formatter.formatToParts(date).map(part => [part.type, part.value]));
    const monthOptions: Intl.DateTimeFormatOptions = { month: 'long' };
    const monthShortOptions: Intl.DateTimeFormatOptions = { month: 'short' };
    const weekdayOptions: Intl.DateTimeFormatOptions = { weekday: 'long' };
    const weekdayShortOptions: Intl.DateTimeFormatOptions = { weekday: 'short' };
    if (timeZone) {
      monthOptions.timeZone = timeZone;
      monthShortOptions.timeZone = timeZone;
      weekdayOptions.timeZone = timeZone;
      weekdayShortOptions.timeZone = timeZone;
    }

    const dayPeriodOptions: Intl.DateTimeFormatOptions = {
      hour: 'numeric',
      hour12: true
    };
    if (timeZone) dayPeriodOptions.timeZone = timeZone;
    const dayPeriod = new Intl.DateTimeFormat('es-PE', dayPeriodOptions)
      .formatToParts(date).find(part => part.type === 'dayPeriod')?.value ?? '';

    return {
      year: values.get('year') ?? '',
      month: values.get('month') ?? '',
      day: values.get('day') ?? '',
      hour: values.get('hour') ?? '',
      minute: values.get('minute') ?? '',
      second: values.get('second') ?? '',
      monthShort: new Intl.DateTimeFormat('es-PE', monthShortOptions).format(date),
      monthLong: new Intl.DateTimeFormat('es-PE', monthOptions).format(date),
      weekdayShort: new Intl.DateTimeFormat('es-PE', weekdayShortOptions).format(date),
      weekdayLong: new Intl.DateTimeFormat('es-PE', weekdayOptions).format(date),
      dayPeriod
    };
  }

  private applyPattern(pattern: string, parts: DateParts): string {
    const hour24 = Number(parts.hour) || 0;
    const hour12 = hour24 % 12 || 12;
    const tokens = pattern.match(/yyyy|MMMM|MMM|EEEE|EEE|yy|MM|M|dd|d|HH|H|hh|h|mm|m|ss|s|a|./g) ?? [];

    return tokens.map(token => {
      switch (token) {
        case 'yyyy': return parts.year.padStart(4, '0');
        case 'yy': return parts.year.slice(-2);
        case 'MMMM': return parts.monthLong;
        case 'MMM': return parts.monthShort;
        case 'MM': return parts.month.padStart(2, '0');
        case 'M': return String(Number(parts.month));
        case 'dd': return parts.day.padStart(2, '0');
        case 'd': return String(Number(parts.day));
        case 'EEEE': return parts.weekdayLong;
        case 'EEE': return parts.weekdayShort;
        case 'HH': return String(hour24).padStart(2, '0');
        case 'H': return String(hour24);
        case 'hh': return String(hour12).padStart(2, '0');
        case 'h': return String(hour12);
        case 'mm': return parts.minute.padStart(2, '0');
        case 'm': return String(Number(parts.minute));
        case 'ss': return parts.second.padStart(2, '0');
        case 's': return String(Number(parts.second));
        case 'a': return parts.dayPeriod.toUpperCase();
        default: return token;
      }
    }).join('');
  }
}
