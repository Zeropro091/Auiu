import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { OrderBookLevel } from '../services/market-data';

@Component({
  selector: 'app-order-book',
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex h-full flex-col text-xs">
      <!-- Column Headers -->
      <div
        class="grid grid-cols-3 border-b border-[#1F242D] px-3 py-2 text-[10px] uppercase tracking-widest text-[#636D7E]"
      >
        <span>Price (USD)</span>
        <span class="text-right">Size</span>
        <span class="text-right">Cumulative</span>
      </div>

      <!-- Asks (Sell Liquidity) -->
      <div class="flex flex-col divide-y divide-[#1F242D]/35">
        @for (row of asks(); track row.price) {
          <button
            type="button"
            (click)="priceSelected.emit(row.price)"
            class="relative grid grid-cols-3 items-center px-3 py-1.5 font-mono-tabular text-[11px] transition-colors duration-100 hover:bg-[#141923] cursor-pointer text-left"
          >
            <div
              class="pointer-events-none absolute inset-y-0 right-0 bg-[#FF453A]/12 transition-all duration-200"
              [style.width.%]="row.depthPct"
            ></div>
            <span class="relative z-10 text-[#FF453A]">{{ row.price | number: '1.2-2' }}</span>
            <span class="relative z-10 text-right text-[#C8D1DF]">{{ row.size | number: '1.1-3' }}</span>
            <span class="relative z-10 text-right text-[#768094]">{{ row.total | number: '1.1-2' }}</span>
          </button>
        }
      </div>

      <!-- Mid-Market Spread Divider -->
      <div
        class="flex items-center justify-between border-y border-[#1F242D] bg-[#07090E] px-3 py-2 font-mono-tabular"
      >
        <div class="flex items-baseline gap-2">
          <span class="text-sm font-medium text-[#FFD60A]">
            {{ markPrice() | number: '1.2-2' }}
          </span>
          <span class="text-[10px] uppercase tracking-widest text-[#636D7E]">Mark</span>
        </div>
        <div class="text-[10px] text-[#8A94A6]">
          Spread {{ spread() | number: '1.2-2' }} &middot; {{ spreadBps() | number: '1.1-1' }} bps
        </div>
      </div>

      <!-- Bids (Buy Liquidity) -->
      <div class="flex flex-col divide-y divide-[#1F242D]/35">
        @for (row of bids(); track row.price) {
          <button
            type="button"
            (click)="priceSelected.emit(row.price)"
            class="relative grid grid-cols-3 items-center px-3 py-1.5 font-mono-tabular text-[11px] transition-colors duration-100 hover:bg-[#141923] cursor-pointer text-left"
          >
            <div
              class="pointer-events-none absolute inset-y-0 right-0 bg-[#00E676]/12 transition-all duration-200"
              [style.width.%]="row.depthPct"
            ></div>
            <span class="relative z-10 text-[#00E676]">{{ row.price | number: '1.2-2' }}</span>
            <span class="relative z-10 text-right text-[#C8D1DF]">{{ row.size | number: '1.1-3' }}</span>
            <span class="relative z-10 text-right text-[#768094]">{{ row.total | number: '1.1-2' }}</span>
          </button>
        }
      </div>

      <!-- Book Imbalance Ratio Bar -->
      <div class="mt-auto border-t border-[#1F242D] px-3 py-2.5">
        <div class="mb-1.5 flex items-center justify-between text-[10px] font-mono-tabular">
          <span class="text-[#00E676]">BID {{ bidRatio() }}%</span>
          <span class="uppercase tracking-widest text-[#636D7E]">Depth Imbalance</span>
          <span class="text-[#FF453A]">ASK {{ askRatio() }}%</span>
        </div>
        <div class="flex h-1 w-full overflow-hidden rounded-full bg-[#141923]">
          <div class="h-full bg-[#00E676] transition-all duration-300" [style.width.%]="bidRatio()"></div>
          <div class="h-full bg-[#FF453A] transition-all duration-300" [style.width.%]="askRatio()"></div>
        </div>
      </div>
    </div>
  `,
})
export class OrderBook {
  readonly asks = input.required<OrderBookLevel[]>();
  readonly bids = input.required<OrderBookLevel[]>();
  readonly markPrice = input.required<number>();
  readonly spread = input.required<number>();
  readonly spreadBps = input.required<number>();
  readonly bidRatio = input.required<number>();
  readonly askRatio = input.required<number>();

  readonly priceSelected = output<number>();
}
