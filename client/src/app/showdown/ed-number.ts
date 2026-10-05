import { Component, input, output } from '@angular/core';

/** Editable number cell styled like the mock's `.ed` chips; highlights user overrides. */
@Component({
  selector: 'app-ed',
  template: `<input
    class="ed"
    type="number"
    [class.changed]="changed()"
    [step]="step()"
    [attr.aria-label]="label()"
    [value]="display()"
    (change)="commit($event)"
    (keydown.enter)="blur($event)"
  />`,
})
export class EdNumber {
  readonly value = input.required<number | null>();
  readonly step = input(0.1);
  readonly digits = input(1);
  readonly changed = input(false);
  readonly label = input('');
  readonly valueChange = output<number>();

  protected display(): string {
    const v = this.value();
    return v === null || !Number.isFinite(v) ? '' : v.toFixed(this.digits());
  }

  protected commit(event: Event): void {
    const v = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(v)) this.valueChange.emit(v);
  }

  protected blur(event: Event): void {
    (event.target as HTMLInputElement).blur();
  }
}
