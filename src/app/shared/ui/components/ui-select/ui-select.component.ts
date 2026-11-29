import { CommonModule } from '@angular/common';
import { AfterContentChecked, AfterContentInit, Component, ContentChildren, EventEmitter, Input, Output, QueryList, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatOption } from '@angular/material/core';

export type UiSelectValue = string | number | null | Array<string | number>;

export interface UiSelectOption {
  value: string | number | null;
  label: string;
  disabled?: boolean;
}

/**
 * ComboBox compartido de OmniStock.
 * Admite tanto opciones declarativas como mat-option proyectados, y funciona
 * con ngModel, formControlName o enlaces value/valueChange.
 */
@Component({
  selector: 'app-ui-select',
  standalone: true,
  imports: [CommonModule, MatFormFieldModule, MatSelectModule],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => UiSelectComponent),
    multi: true
  }],
  templateUrl: './ui-select.component.html',
  styleUrl: './ui-select.component.scss',
  host: { class: 'inventory-select' }
})
export class UiSelectComponent implements ControlValueAccessor, AfterContentInit, AfterContentChecked {
  @Input() id = '';
  @Input() value: UiSelectValue = '';
  @Input() options: UiSelectOption[] = [];
  @Input() ariaLabel = '';
  @Input() label = '';
  @Input() placeholder = '';
  @Input() disabled = false;
  @Input() required = false;
  @Input() invalid = false;
  @Input() multiple = false;
  @Input() allowEmpty = false;
  @Input() emptyLabel = 'Todos';
  @Input() panelClass: string | string[] = ['inventory-select-options', 'inv-standard-select-panel'];
  @Input() ariaLabelledby: string | null = null;

  @ContentChildren(MatOption, { descendants: true })
  private projectedOptionsQuery!: QueryList<MatOption>;
  private projectedOptions: UiSelectOption[] = [];

  readonly trackOption = (_index: number, option: UiSelectOption): string =>
    `${typeof option.value}:${String(option.value)}`;

  get effectiveOptions(): UiSelectOption[] {
    return this.options.length ? this.options : this.projectedOptions;
  }

  ngAfterContentInit(): void {
    this.syncProjectedOptions();
  }

  ngAfterContentChecked(): void {
    this.syncProjectedOptions();
  }

  private syncProjectedOptions(): void {
    if (this.options.length || !this.projectedOptionsQuery) return;

    const next = this.projectedOptionsQuery.map(option => ({
      value: option.value,
      label: option.viewValue,
      disabled: option.disabled
    }));
    const unchanged = next.length === this.projectedOptions.length &&
      next.every((option, index) => {
        const current = this.projectedOptions[index];
        return current &&
          Object.is(current.value, option.value) &&
          current.label === option.label &&
          current.disabled === option.disabled;
      });
    if (!unchanged) this.projectedOptions = next;
  }

  @Output() readonly valueChange = new EventEmitter<UiSelectValue>();
  @Output() readonly selectionChange = new EventEmitter<{ value: any }>();
  @Output() readonly openedChange = new EventEmitter<boolean>();

  private onChange: (value: UiSelectValue) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: UiSelectValue): void {
    this.value = value ?? (this.multiple ? [] : '');
  }

  registerOnChange(fn: (value: UiSelectValue) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; }

  handleOpenedChange(open: boolean): void {
    this.openedChange.emit(open);
    if (!open) this.onTouched();
  }

  select(value: UiSelectValue): void {
    if (this.disabled) return;
    this.value = value;
    this.valueChange.emit(value);
    this.selectionChange.emit({ value });
    this.onChange(value);
    this.onTouched();
  }
}
