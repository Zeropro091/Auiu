import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  MarketData,
  OrderConfirmation,
  OrderSide,
  OrderType,
} from '../services/market-data';

@Component({
  selector: 'app-order-drawer',
  imports: [ReactiveFormsModule, DecimalPipe, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-40 flex justify-end bg-black/65 backdrop-blur-xs"
        tabindex="-1"
        (click)="onBackdropClick($event)"
        (keydown.escape)="closed.emit()"
        role="dialog"
        aria-modal="true"
        aria-label="Place Order"
      >
        <aside
          class="flex h-full w-full max-w-md flex-col border-l border-[#1F242D] bg-[#0B0E14] text-[#E6ECF5]"
        >
          <!-- Drawer Header -->
          <div class="flex items-center justify-between border-b border-[#1F242D] px-6 py-4">
            <div>
              <h2 class="font-display text-base font-medium tracking-tight text-white">
                Order Execution Ticket
              </h2>
              <p class="mt-0.5 text-[11px] uppercase tracking-widest text-[#6A7487]">
                Direct Market Routing &middot; Axon-X
              </p>
            </div>
            <button
              type="button"
              (click)="closed.emit()"
              class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1F242D] text-[#8A94A6] transition-colors hover:border-[#364052] hover:text-white cursor-pointer"
              aria-label="Close order ticket"
            >
              <mat-icon class="!h-4 !w-4 !text-[18px]">close</mat-icon>
            </button>
          </div>

          <!-- Form Body -->
          <form
            [formGroup]="orderForm"
            (ngSubmit)="onSubmit()"
            class="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5"
          >
            <!-- Side Segmented Selector -->
            <div class="grid grid-cols-2 gap-1 rounded-lg border border-[#1F242D] bg-[#050507] p-1">
              <button
                type="button"
                (click)="setSide('BUY')"
                class="rounded-md py-2 text-xs font-medium uppercase tracking-widest transition-colors cursor-pointer"
                [class]="
                  selectedSide() === 'BUY'
                    ? 'bg-[#00E676]/15 text-[#00E676] border border-[#00E676]/40'
                    : 'text-[#768094] hover:text-[#C8D1DF] border border-transparent'
                "
              >
                Buy
              </button>
              <button
                type="button"
                (click)="setSide('SELL')"
                class="rounded-md py-2 text-xs font-medium uppercase tracking-widest transition-colors cursor-pointer"
                [class]="
                  selectedSide() === 'SELL'
                    ? 'bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/40'
                    : 'text-[#768094] hover:text-[#C8D1DF] border border-transparent'
                "
              >
                Sell
              </button>
            </div>

            <!-- Instrument Select -->
            <div class="flex flex-col gap-1.5">
              <label
                for="order-symbol"
                class="text-[10px] uppercase tracking-widest text-[#768094]"
              >
                Instrument
              </label>
              <select
                id="order-symbol"
                formControlName="symbol"
                class="w-full rounded-lg border border-[#1F242D] bg-[#050507] px-3.5 py-2.5 font-mono-tabular text-sm text-white outline-none transition-colors focus:border-[#FF8A00]"
              >
                @for (inst of market.instruments(); track inst.symbol) {
                  <option [value]="inst.symbol">
                    {{ inst.symbol }} — {{ inst.name }}
                  </option>
                }
              </select>
              <div class="flex items-center justify-between text-[11px] font-mono-tabular text-[#768094]">
                <span>Mark Price</span>
                <span class="text-[#FFD60A]">
                  \${{ currentInstrument().price | number: '1.2-2' }}
                </span>
              </div>
            </div>

            <!-- Order Type Segmented Selector -->
            <div class="flex flex-col gap-1.5">
              <span class="text-[10px] uppercase tracking-widest text-[#768094]">Order Type</span>
              <div class="grid grid-cols-2 gap-1 rounded-lg border border-[#1F242D] bg-[#050507] p-1">
                <button
                  type="button"
                  (click)="setType('MARKET')"
                  class="rounded-md py-1.5 text-xs font-medium uppercase tracking-widest transition-colors cursor-pointer"
                  [class]="
                    selectedType() === 'MARKET'
                      ? 'bg-[#161C28] text-white'
                      : 'text-[#768094] hover:text-[#C8D1DF]'
                  "
                >
                  Market
                </button>
                <button
                  type="button"
                  (click)="setType('LIMIT')"
                  class="rounded-md py-1.5 text-xs font-medium uppercase tracking-widest transition-colors cursor-pointer"
                  [class]="
                    selectedType() === 'LIMIT'
                      ? 'bg-[#161C28] text-white'
                      : 'text-[#768094] hover:text-[#C8D1DF]'
                  "
                >
                  Limit
                </button>
              </div>
            </div>

            <!-- Limit Price (Conditional) -->
            @if (selectedType() === 'LIMIT') {
              <div class="flex flex-col gap-1.5">
                <label
                  for="order-limit"
                  class="text-[10px] uppercase tracking-widest text-[#768094]"
                >
                  Limit Price (USD)
                </label>
                <input
                  id="order-limit"
                  type="number"
                  step="any"
                  formControlName="limitPrice"
                  class="w-full rounded-lg border border-[#1F242D] bg-[#050507] px-3.5 py-2.5 font-mono-tabular text-sm text-white outline-none transition-colors focus:border-[#FF8A00]"
                />
              </div>
            }

            <!-- Quantity Input -->
            <div class="flex flex-col gap-1.5">
              <div class="flex items-center justify-between">
                <label
                  for="order-qty"
                  class="text-[10px] uppercase tracking-widest text-[#768094]"
                >
                  Quantity
                </label>
                <span class="font-mono-tabular text-[11px] text-[#768094]">
                  Held: {{ heldQuantity() | number: '1.0-4' }}
                </span>
              </div>
              <input
                id="order-qty"
                type="number"
                step="any"
                formControlName="quantity"
                class="w-full rounded-lg border border-[#1F242D] bg-[#050507] px-3.5 py-2.5 font-mono-tabular text-sm text-white outline-none transition-colors focus:border-[#FF8A00]"
              />
              <div class="flex items-center gap-2 pt-1">
                @for (pct of quickPcts; track pct) {
                  <button
                    type="button"
                    (click)="applyQuickSize(pct)"
                    class="flex-1 rounded border border-[#1F242D] bg-[#050507] py-1 font-mono-tabular text-[10px] text-[#8A94A6] transition-colors hover:border-[#FF8A00]/60 hover:text-white cursor-pointer"
                  >
                    {{ pct }}%
                  </button>
                }
              </div>
            </div>

            <!-- Order Summary Hairline Block -->
            <div class="border-y border-[#1F242D] py-4 space-y-2.5 font-mono-tabular text-xs">
              <div class="flex items-center justify-between">
                <span class="text-[#768094]">Estimated Fill Price</span>
                <span class="text-[#E6ECF5]">\${{ estimatedPrice() | number: '1.2-2' }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[#768094]">Estimated Notional</span>
                <span class="text-sm font-medium text-white">
                  \${{ estimatedNotional() | number: '1.2-2' }}
                </span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[#768094]">Available Buying Power</span>
                <span class="text-[#38BDF8]">
                  \${{ market.cashBalance() | number: '1.2-2' }}
                </span>
              </div>
            </div>

            @if (errorMessage()) {
              <div
                class="rounded-lg border border-[#FF453A]/45 bg-[#FF453A]/10 px-3.5 py-2.5 text-xs text-[#FF453A]"
                role="alert"
              >
                {{ errorMessage() }}
              </div>
            }

            @if (lastConfirmation(); as conf) {
              <div
                class="rounded-lg border border-[#00E676]/40 bg-[#00E676]/10 px-3.5 py-2.5 text-xs text-[#00E676]"
              >
                Filled {{ conf.side }} {{ conf.quantity | number: '1.0-4' }} {{ conf.symbol }} at
                \${{ conf.fillPrice | number: '1.2-2' }} ({{ conf.id }})
              </div>
            }

            <div class="mt-auto pt-2 flex flex-col gap-2.5">
              <button
                type="submit"
                class="inline-flex w-full items-center justify-center gap-2 rounded-lg py-3 text-xs font-medium uppercase tracking-widest transition-all cursor-pointer"
                [class]="
                  selectedSide() === 'BUY'
                    ? 'bg-[#00E676] text-[#050507] hover:bg-[#19F088]'
                    : 'bg-[#FF453A] text-white hover:bg-[#FF5B52]'
                "
              >
                <mat-icon class="!h-4 !w-4 !text-[16px]">bolt</mat-icon>
                <span>
                  Submit {{ selectedSide() === 'BUY' ? 'Buy' : 'Sell' }} Order
                </span>
              </button>
              <button
                type="button"
                (click)="closed.emit()"
                class="w-full rounded-lg border border-[#1F242D] py-2.5 text-xs uppercase tracking-widest text-[#8A94A6] transition-colors hover:border-[#333C4B] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </aside>
      </div>
    }
  `,
})
export class OrderDrawer {
  readonly market = inject(MarketData);

  readonly open = input.required<boolean>();
  readonly initialSymbol = input<string>('NVDA');
  readonly initialLimitPrice = input<number | null>(null);
  readonly closed = output<void>();

  readonly selectedSide = signal<OrderSide>('BUY');
  readonly selectedType = signal<OrderType>('MARKET');
  readonly errorMessage = signal<string | null>(null);
  readonly lastConfirmation = signal<OrderConfirmation | null>(null);
  readonly quickPcts = [10, 25, 50, 100];

  readonly orderForm = new FormGroup({
    symbol: new FormControl('NVDA', { nonNullable: true }),
    quantity: new FormControl<number>(10, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.0001)],
    }),
    limitPrice: new FormControl<number>(148.62, { nonNullable: true }),
  });

  private readonly formSymbol = signal<string>('NVDA');
  private readonly formQty = signal<number>(10);
  private readonly formLimit = signal<number>(148.62);

  readonly currentInstrument = computed(() => {
    const sym = this.formSymbol();
    return this.market.instruments().find((i) => i.symbol === sym) ?? this.market.activeInstrument();
  });

  readonly heldQuantity = computed(() => {
    const sym = this.formSymbol();
    return this.market.positions().find((p) => p.symbol === sym)?.quantity ?? 0;
  });

  readonly estimatedPrice = computed(() => {
    return this.selectedType() === 'LIMIT' && this.formLimit() > 0
      ? this.formLimit()
      : this.currentInstrument().price;
  });

  readonly estimatedNotional = computed(() => {
    const qty = Math.max(0, Number(this.formQty()) || 0);
    return qty * this.estimatedPrice();
  });

  constructor() {
    this.orderForm.controls.symbol.valueChanges.subscribe((sym) => {
      this.formSymbol.set(sym);
      const inst = this.market.instruments().find((i) => i.symbol === sym);
      if (inst) {
        this.orderForm.controls.limitPrice.setValue(inst.price, { emitEvent: true });
      }
      this.errorMessage.set(null);
    });

    this.orderForm.controls.quantity.valueChanges.subscribe((q) => {
      this.formQty.set(Number(q) || 0);
      this.errorMessage.set(null);
    });

    this.orderForm.controls.limitPrice.valueChanges.subscribe((lp) => {
      this.formLimit.set(Number(lp) || 0);
    });

    effect(() => {
      if (this.open()) {
        const sym = this.initialSymbol();
        const lp = this.initialLimitPrice();
        const inst = this.market.instruments().find((i) => i.symbol === sym);
        this.orderForm.controls.symbol.setValue(sym);
        this.formSymbol.set(sym);
        this.errorMessage.set(null);
        this.lastConfirmation.set(null);

        if (lp !== null && lp > 0) {
          this.selectedType.set('LIMIT');
          this.orderForm.controls.limitPrice.setValue(lp);
          this.formLimit.set(lp);
        } else {
          this.selectedType.set('MARKET');
          const defaultPrice = inst?.price ?? 100;
          this.orderForm.controls.limitPrice.setValue(defaultPrice);
          this.formLimit.set(defaultPrice);
        }

        const defaultQty = inst && inst.price > 10_000 ? 0.25 : inst && inst.price > 1_000 ? 2 : 25;
        this.orderForm.controls.quantity.setValue(defaultQty);
        this.formQty.set(defaultQty);
      }
    });
  }

  setSide(side: OrderSide): void {
    this.selectedSide.set(side);
    this.errorMessage.set(null);
  }

  setType(type: OrderType): void {
    this.selectedType.set(type);
    if (type === 'LIMIT') {
      const price = this.currentInstrument().price;
      this.orderForm.controls.limitPrice.setValue(price);
      this.formLimit.set(price);
    }
  }

  applyQuickSize(pct: number): void {
    const price = Math.max(0.01, this.estimatedPrice());
    if (this.selectedSide() === 'BUY') {
      const budget = (this.market.cashBalance() * pct) / 100;
      const qty = price > 1_000 ? Number((budget / price).toFixed(4)) : Math.floor(budget / price);
      const finalQty = Math.max(price > 1_000 ? 0.01 : 1, qty);
      this.orderForm.controls.quantity.setValue(finalQty);
      this.formQty.set(finalQty);
    } else {
      const held = this.heldQuantity();
      const qty = price > 1_000 ? Number(((held * pct) / 100).toFixed(4)) : Math.floor((held * pct) / 100);
      this.orderForm.controls.quantity.setValue(Math.max(0, qty));
      this.formQty.set(Math.max(0, qty));
    }
  }

  onSubmit(): void {
    const raw = this.orderForm.getRawValue();
    const res = this.market.submitOrder({
      symbol: raw.symbol,
      side: this.selectedSide(),
      type: this.selectedType(),
      quantity: Number(raw.quantity),
      limitPrice: this.selectedType() === 'LIMIT' ? Number(raw.limitPrice) : undefined,
    });

    if (res.ok) {
      this.errorMessage.set(null);
      this.lastConfirmation.set(res.confirmation);
    } else {
      this.lastConfirmation.set(null);
      this.errorMessage.set(res.error);
    }
  }

  onEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }
}
