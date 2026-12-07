import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser, DecimalPipe } from '@angular/common';
import { CandlePoint } from '../services/market-data';

export type ChartMode = 'spline' | 'candles' | 'volatility';

@Component({
  selector: 'app-glow-chart',
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex h-full w-full flex-col">
      <!-- Tabular Hover Readout Strip -->
      <div
        class="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-[#1F242D] px-4 py-2 text-[11px] font-mono-tabular text-[#8A94A6]"
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span class="uppercase tracking-widest text-[#5E6778]">{{ activePoint().label }}</span>
          <span>
            O <span class="text-[#E6ECF5]">{{ activePoint().open | number: '1.2-2' }}</span>
          </span>
          <span>
            H <span class="text-[#00E676]">{{ activePoint().high | number: '1.2-2' }}</span>
          </span>
          <span>
            L <span class="text-[#FF453A]">{{ activePoint().low | number: '1.2-2' }}</span>
          </span>
          <span>
            C <span class="text-[#FFD60A]">{{ activePoint().close | number: '1.2-2' }}</span>
          </span>
          <span>
            VOL <span class="text-[#E6ECF5]">{{ activePoint().volume | number: '1.0-0' }}</span>
          </span>
        </div>

        <div class="flex items-center gap-4">
          @if (mode() === 'volatility') {
            <span class="text-[#38BDF8]">
              IV {{ activePoint().volatility | number: '1.1-1' }}%
            </span>
          } @else if (showBenchmark()) {
            <span class="text-[#38BDF8]">
              IDX {{ activePoint().benchmark | number: '1.2-2' }}
            </span>
          }
          <span
            [class]="
              periodDeltaPct() >= 0 ? 'text-[#00E676]' : 'text-[#FF453A]'
            "
          >
            {{ periodDeltaPct() >= 0 ? '+' : '' }}{{ periodDeltaPct() | number: '1.2-2' }}%
          </span>
        </div>
      </div>

      <!-- Canvas Viewport -->
      <div
        #chartHost
        class="relative min-h-[290px] w-full flex-1 cursor-crosshair overflow-hidden"
        (pointermove)="onPointerMove($event)"
        (pointerleave)="onPointerLeave()"
      >
        <canvas #chartCanvas class="block h-full w-full"></canvas>
      </div>
    </div>
  `,
})
export class GlowChart implements AfterViewInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('chartCanvas');
  private readonly hostRef = viewChild<ElementRef<HTMLDivElement>>('chartHost');

  readonly points = input.required<CandlePoint[]>();
  readonly mode = input<ChartMode>('spline');
  readonly showBenchmark = input<boolean>(true);
  readonly symbol = input<string>('NVDA');

  readonly hoverIndex = signal<number | null>(null);

  readonly activePoint = computed<CandlePoint>(() => {
    const list = this.points();
    if (list.length === 0) {
      return {
        label: '--',
        open: 0,
        high: 0,
        low: 0,
        close: 0,
        volume: 0,
        benchmark: 0,
        volatility: 0,
      };
    }
    const idx = this.hoverIndex();
    if (idx !== null && idx >= 0 && idx < list.length) {
      return list[idx];
    }
    return list[list.length - 1];
  });

  readonly periodDeltaPct = computed(() => {
    const list = this.points();
    if (list.length < 2) return 0;
    const first = list[0].open;
    const curr = this.activePoint().close;
    return first > 0 ? ((curr - first) / first) * 100 : 0;
  });

  private resizeObserver: ResizeObserver | null = null;
  private width = 800;
  private height = 320;
  private viewReady = false;

  constructor() {
    effect(() => {
      // Re-render whenever reactive inputs or hover state change
      this.points();
      this.mode();
      this.showBenchmark();
      this.hoverIndex();
      this.symbol();
      if (this.viewReady) {
        this.draw();
      }
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const hostEl = this.hostRef()?.nativeElement;
    if (!hostEl) return;

    const measure = () => {
      const rect = hostEl.getBoundingClientRect();
      this.width = Math.max(240, Math.floor(rect.width));
      this.height = Math.max(240, Math.floor(rect.height));
      this.draw();
    };

    this.viewReady = true;
    measure();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => measure());
      this.resizeObserver.observe(hostEl);
    }
  }

  ngOnDestroy(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
  }

  onPointerMove(event: PointerEvent): void {
    const hostEl = this.hostRef()?.nativeElement;
    const list = this.points();
    if (!hostEl || list.length === 0) return;

    const rect = hostEl.getBoundingClientRect();
    const padLeft = 16;
    const padRight = 68;
    const usableW = Math.max(1, rect.width - padLeft - padRight);
    const relX = event.clientX - rect.left - padLeft;
    const ratio = Math.max(0, Math.min(1, relX / usableW));
    const idx = Math.round(ratio * (list.length - 1));
    this.hoverIndex.set(idx);
  }

  onPointerLeave(): void {
    this.hoverIndex.set(null);
  }

  private draw(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const list = this.points();
    if (list.length < 2) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.width;
    const h = this.height;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Clear with deep obsidian-slate backdrop
    ctx.clearRect(0, 0, w, h);

    const padTop = 20;
    const padBottom = 30;
    const padLeft = 16;
    const padRight = 68;
    const chartW = Math.max(10, w - padLeft - padRight);
    const chartH = Math.max(10, h - padTop - padBottom);
    const mode = this.mode();

    // Compute Y domain
    let minVal = Infinity;
    let maxVal = -Infinity;
    if (mode === 'volatility') {
      for (const p of list) {
        minVal = Math.min(minVal, p.volatility * 0.78);
        maxVal = Math.max(maxVal, p.volatility * 1.15);
      }
    } else {
      for (const p of list) {
        minVal = Math.min(minVal, p.low);
        maxVal = Math.max(maxVal, p.high);
        if (this.showBenchmark() && mode === 'spline') {
          minVal = Math.min(minVal, p.benchmark);
          maxVal = Math.max(maxVal, p.benchmark);
        }
      }
    }

    const span = Math.max(0.0001, maxVal - minVal);
    minVal -= span * 0.08;
    maxVal += span * 0.1;
    const range = maxVal - minVal;

    const xOf = (i: number) => padLeft + (i / (list.length - 1)) * chartW;
    const yOf = (val: number) => padTop + (1 - (val - minVal) / range) * chartH;

    // Subtle horizontal hairline grid + right-axis tabular labels
    const gridRows = 5;
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';

    for (let r = 0; r <= gridRows; r++) {
      const y = padTop + (r / gridRows) * chartH;
      const val = maxVal - (r / gridRows) * range;
      ctx.strokeStyle = 'rgba(31, 36, 45, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, Math.round(y) + 0.5);
      ctx.lineTo(w - padRight, Math.round(y) + 0.5);
      ctx.stroke();

      ctx.fillStyle = '#626C7E';
      const formatted =
        mode === 'volatility'
          ? `${val.toFixed(1)}%`
          : val >= 10_000
            ? val.toLocaleString('en-US', { maximumFractionDigits: 0 })
            : val.toFixed(2);
      ctx.fillText(formatted, w - 8, y);
    }

    // Bottom time ticks
    const tickCount = 6;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#566070';
    for (let t = 0; t < tickCount; t++) {
      const idx = Math.round((t / (tickCount - 1)) * (list.length - 1));
      const x = xOf(idx);
      ctx.fillText(list[idx].label, x, h - 18);
    }

    // Volume micro-bars along bottom baseline (for price modes)
    if (mode !== 'volatility') {
      const maxVol = Math.max(...list.map((p) => p.volume), 1);
      const barW = Math.max(2, (chartW / list.length) * 0.56);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const barH = (p.volume / maxVol) * (chartH * 0.16);
        const x = xOf(i) - barW * 0.5;
        const y = padTop + chartH - barH;
        ctx.fillStyle = p.close >= p.open ? 'rgba(0, 230, 118, 0.13)' : 'rgba(255, 69, 58, 0.13)';
        ctx.fillRect(x, y, barW, barH);
      }
    }

    // Render Primary Visualization Mode
    if (mode === 'spline') {
      // Optional benchmark cyan dashed curve
      if (this.showBenchmark()) {
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < list.length; i++) {
          const x = xOf(i);
          const y = yOf(list[i].benchmark);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.restore();
      }

      // Soft warm neon vertical area gradient fill beneath curve
      const areaGrad = ctx.createLinearGradient(0, padTop, 0, padTop + chartH);
      areaGrad.addColorStop(0, 'rgba(255, 138, 0, 0.22)');
      areaGrad.addColorStop(0.55, 'rgba(255, 59, 48, 0.07)');
      areaGrad.addColorStop(1, 'rgba(5, 5, 7, 0)');

      ctx.beginPath();
      ctx.moveTo(xOf(0), yOf(list[0].close));
      for (let i = 1; i < list.length; i++) {
        const prevX = xOf(i - 1);
        const prevY = yOf(list[i - 1].close);
        const currX = xOf(i);
        const currY = yOf(list[i].close);
        const cx = (prevX + currX) * 0.5;
        ctx.bezierCurveTo(cx, prevY, cx, currY, currX, currY);
      }
      ctx.lineTo(xOf(list.length - 1), padTop + chartH);
      ctx.lineTo(xOf(0), padTop + chartH);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();

      // Multi-pass warm neon stroke (crimson -> orange -> electric yellow)
      const strokeGrad = ctx.createLinearGradient(padLeft, 0, padLeft + chartW, 0);
      strokeGrad.addColorStop(0, '#FF3B30');
      strokeGrad.addColorStop(0.55, '#FF8A00');
      strokeGrad.addColorStop(1, '#FFD60A');

      const traceCurve = () => {
        ctx.beginPath();
        ctx.moveTo(xOf(0), yOf(list[0].close));
        for (let i = 1; i < list.length; i++) {
          const prevX = xOf(i - 1);
          const prevY = yOf(list[i - 1].close);
          const currX = xOf(i);
          const currY = yOf(list[i].close);
          const cx = (prevX + currX) * 0.5;
          ctx.bezierCurveTo(cx, prevY, cx, currY, currX, currY);
        }
      };

      // Glow pass
      ctx.save();
      traceCurve();
      ctx.strokeStyle = strokeGrad;
      ctx.lineWidth = 4.5;
      ctx.globalAlpha = 0.24;
      ctx.stroke();
      ctx.restore();

      // Crisp core pass
      traceCurve();
      ctx.strokeStyle = strokeGrad;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else if (mode === 'candles') {
      const candleW = Math.max(3, Math.min(10, (chartW / list.length) * 0.62));
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const x = xOf(i);
        const isUp = p.close >= p.open;
        const color = isUp ? '#00E676' : '#FF453A';
        const openY = yOf(p.open);
        const closeY = yOf(p.close);
        const highY = yOf(p.high);
        const lowY = yOf(p.low);

        // Wick
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, highY);
        ctx.lineTo(Math.round(x) + 0.5, lowY);
        ctx.stroke();

        // Body
        const bodyTop = Math.min(openY, closeY);
        const bodyH = Math.max(1.5, Math.abs(closeY - openY));
        ctx.fillStyle = isUp ? 'rgba(0, 230, 118, 0.85)' : 'rgba(255, 69, 58, 0.85)';
        ctx.fillRect(x - candleW * 0.5, bodyTop, candleW, bodyH);
      }
    } else {
      // Volatility envelope (cyan realized + warm amber upper implied band)
      const areaGrad = ctx.createLinearGradient(0, padTop, 0, padTop + chartH);
      areaGrad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      areaGrad.addColorStop(1, 'rgba(5, 5, 7, 0)');

      ctx.beginPath();
      for (let i = 0; i < list.length; i++) {
        const x = xOf(i);
        const y = yOf(list[i].volatility);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineTo(xOf(list.length - 1), padTop + chartH);
      ctx.lineTo(xOf(0), padTop + chartH);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();

      // Implied upper band
      ctx.beginPath();
      for (let i = 0; i < list.length; i++) {
        const x = xOf(i);
        const y = yOf(list[i].volatility * 1.09);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255, 138, 0, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Realized cyan line
      ctx.beginPath();
      for (let i = 0; i < list.length; i++) {
        const x = xOf(i);
        const y = yOf(list[i].volatility);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Active / Hovered Data Node Radial Glow & Hairline Crosshair
    const activeIdx = this.hoverIndex() ?? list.length - 1;
    const node = list[activeIdx];
    const nx = xOf(activeIdx);
    const ny = yOf(mode === 'volatility' ? node.volatility : node.close);

    if (this.hoverIndex() !== null) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 214, 10, 0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(Math.round(nx) + 0.5, padTop);
      ctx.lineTo(Math.round(nx) + 0.5, padTop + chartH);
      ctx.moveTo(padLeft, Math.round(ny) + 0.5);
      ctx.lineTo(w - padRight, Math.round(ny) + 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // Soft radial glow behind active data node
    const nodeColor = mode === 'volatility' ? '56, 189, 248' : '255, 214, 10';
    const nodeGlow = ctx.createRadialGradient(nx, ny, 0, nx, ny, 22);
    nodeGlow.addColorStop(0, `rgba(${nodeColor}, 0.65)`);
    nodeGlow.addColorStop(0.4, `rgba(${nodeColor}, 0.18)`);
    nodeGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = nodeGlow;
    ctx.beginPath();
    ctx.arc(nx, ny, 22, 0, Math.PI * 2);
    ctx.fill();

    // Crisp node core
    ctx.fillStyle = mode === 'volatility' ? '#38BDF8' : '#FFD60A';
    ctx.beginPath();
    ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#050507';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
