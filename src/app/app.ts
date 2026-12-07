import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { SingularitySplash } from './components/singularity-splash';
import { ChartMode, GlowChart } from './components/glow-chart';
import { OrderBook } from './components/order-book';
import { FluxRadar } from './components/flux-radar';
import { Sparkline } from './components/sparkline';
import { OrderDrawer } from './components/order-drawer';
import { AssetSector, MarketData, MarketInstrument, Timeframe } from './services/market-data';

type TerminalView = 'overview' | 'markets' | 'orderflow' | 'portfolio';
type TapeFilter = 'ALL' | 'ACTIVE' | 'BUY' | 'SELL';
type SortField = 'symbol' | 'price' | 'change' | 'volume' | 'volatility';

@Component({
  selector: 'app-root',
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    MatIconModule,
    SingularitySplash,
    GlowChart,
    OrderBook,
    FluxRadar,
    Sparkline,
    OrderDrawer,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly market = inject(MarketData);

  // Start on the full-screen minimalist Particle Singularity Splash Screen
  readonly showSplash = signal<boolean>(true);
  readonly activeView = signal<TerminalView>('overview');
  readonly chartMode = signal<ChartMode>('spline');
  readonly showBenchmark = signal<boolean>(true);
  readonly tapeFilter = signal<TapeFilter>('ALL');

  // Markets Screener Controls
  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly searchQuery = signal<string>('');
  readonly sectorFilter = signal<'All' | AssetSector>('All');
  readonly sortField = signal<SortField>('volume');
  readonly sortDesc = signal<boolean>(true);

  // Order Drawer State
  readonly orderDrawerOpen = signal<boolean>(false);
  readonly orderDrawerSymbol = signal<string>('NVDA');
  readonly orderDrawerLimitPrice = signal<number | null>(null);

  readonly timeframes: Timeframe[] = ['1H', '1D', '1W', '1M', '1Y'];
  readonly sectors: ('All' | AssetSector)[] = ['All', 'Equities', 'Crypto', 'Indices', 'Commodities'];
  readonly tapeFilters: TapeFilter[] = ['ALL', 'ACTIVE', 'BUY', 'SELL'];

  readonly filteredInstruments = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const sector = this.sectorFilter();
    const field = this.sortField();
    const desc = this.sortDesc();

    const filtered = this.market.instruments().filter((inst) => {
      if (sector !== 'All' && inst.sector !== sector) return false;
      if (!q) return true;
      return inst.symbol.toLowerCase().includes(q) || inst.name.toLowerCase().includes(q);
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (field === 'symbol') cmp = a.symbol.localeCompare(b.symbol);
      else if (field === 'price') cmp = a.price - b.price;
      else if (field === 'change') cmp = this.changePct(a) - this.changePct(b);
      else if (field === 'volume') cmp = a.volume24h - b.volume24h;
      else if (field === 'volatility') cmp = a.volatility - b.volatility;
      return desc ? -cmp : cmp;
    });
  });

  readonly filteredTape = computed(() => {
    const mode = this.tapeFilter();
    const activeSym = this.market.selectedSymbol();
    return this.market.executionTape().filter((fill) => {
      if (mode === 'ACTIVE') return fill.symbol === activeSym;
      if (mode === 'BUY') return fill.side === 'BUY';
      if (mode === 'SELL') return fill.side === 'SELL';
      return true;
    });
  });

  constructor() {
    this.searchControl.valueChanges.subscribe((val) => {
      this.searchQuery.set(val);
    });
  }

  enterFromSplash(): void {
    this.showSplash.set(false);
  }

  reopenSplash(): void {
    this.showSplash.set(true);
  }

  setView(view: TerminalView): void {
    this.activeView.set(view);
  }

  selectInstrument(symbol: string, switchToOverview = false): void {
    this.market.selectSymbol(symbol);
    if (switchToOverview) {
      this.activeView.set('overview');
    }
  }

  openOrderTicket(symbol?: string, limitPrice: number | null = null): void {
    this.orderDrawerSymbol.set(symbol ?? this.market.selectedSymbol());
    this.orderDrawerLimitPrice.set(limitPrice);
    this.orderDrawerOpen.set(true);
  }

  closeOrderTicket(): void {
    this.orderDrawerOpen.set(false);
  }

  toggleSort(field: SortField): void {
    if (this.sortField() === field) {
      this.sortDesc.update((v) => !v);
    } else {
      this.sortField.set(field);
      this.sortDesc.set(field !== 'symbol');
    }
  }

  changePct(inst: MarketInstrument): number {
    return ((inst.price - inst.openPrice) / Math.max(0.0001, inst.openPrice)) * 100;
  }

  formatCompactVolume(val: number): string {
    if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B`;
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
    return val.toFixed(0);
  }
}
