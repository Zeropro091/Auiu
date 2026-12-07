import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { DecimalPipe, isPlatformBrowser } from '@angular/common';

export interface SectorNode {
  label: string;
  value: number;
  pct: number;
}

@Component({
  selector: 'app-flux-radar',
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex h-full flex-col justify-between gap-4">
      <div #radarHost class="relative mx-auto h-[210px] w-full max-w-[260px]">
        <canvas #radarCanvas class="block h-full w-full"></canvas>
      </div>

      <div class="grid grid-cols-1 gap-1.5 border-t border-[#1F242D] pt-3">
        @for (item of allocations(); track item.label; let idx = $index) {
          <button
            type="button"
            (pointerenter)="activeIndex.set(idx)"
            (pointerleave)="activeIndex.set(null)"
            (click)="activeIndex.set(activeIndex() === idx ? null : idx)"
            class="flex items-center justify-between rounded px-2 py-1 text-left transition-colors duration-150 cursor-pointer"
            [class.bg-[#131823]]="activeIndex() === idx"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <span
                class="h-1.5 w-1.5 shrink-0 rounded-full"
                [style.backgroundColor]="accentForIndex(idx)"
              ></span>
              <span class="truncate text-xs text-[#C8D1DF]">{{ item.label }}</span>
            </div>
            <div class="flex items-center gap-3 font-mono-tabular text-xs shrink-0">
              <span class="text-[#788296]">
                \${{ item.value | number: '1.0-0' }}
              </span>
              <span class="w-12 text-right text-[#E6ECF5]">
                {{ item.pct | number: '1.1-1' }}%
              </span>
            </div>
          </button>
        }
      </div>
    </div>
  `,
})
export class FluxRadar implements AfterViewInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('radarCanvas');
  private readonly hostRef = viewChild<ElementRef<HTMLDivElement>>('radarHost');

  readonly allocations = input.required<SectorNode[]>();
  readonly activeIndex = signal<number | null>(null);

  private readonly palette = ['#FF8A00', '#FFD60A', '#38BDF8', '#FF3B30', '#00E676'];
  private resizeObserver: ResizeObserver | null = null;
  private width = 240;
  private height = 210;
  private ready = false;

  constructor() {
    effect(() => {
      this.allocations();
      this.activeIndex();
      if (this.ready) {
        this.draw();
      }
    });
  }

  accentForIndex(idx: number): string {
    return this.palette[idx % this.palette.length];
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const hostEl = this.hostRef()?.nativeElement;
    if (!hostEl) return;

    const measure = () => {
      const rect = hostEl.getBoundingClientRect();
      this.width = Math.max(160, Math.floor(rect.width));
      this.height = Math.max(160, Math.floor(rect.height));
      this.draw();
    };

    this.ready = true;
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

  private draw(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const items = this.allocations();
    if (items.length === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.width;
    const h = this.height;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.min(w, h) * 0.37;
    const count = items.length;
    const maxPct = Math.max(...items.map((i) => i.pct), 35);

    // Concentric 1px orbital rings
    for (let ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (maxR * ring) / 4, 0, Math.PI * 2);
      ctx.strokeStyle = ring === 4 ? 'rgba(31, 36, 45, 0.95)' : 'rgba(31, 36, 45, 0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Radial axes + outer micro labels
    const coords: { x: number; y: number; angle: number }[] = [];
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / count;
      const ax = cx + Math.cos(angle) * maxR;
      const ay = cy + Math.sin(angle) * maxR;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ax, ay);
      ctx.strokeStyle = 'rgba(31, 36, 45, 0.75)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const norm = Math.max(0.18, items[i].pct / maxPct);
      coords.push({
        x: cx + Math.cos(angle) * maxR * norm,
        y: cy + Math.sin(angle) * maxR * norm,
        angle,
      });

      const lx = cx + Math.cos(angle) * (maxR + 17);
      const ly = cy + Math.sin(angle) * (maxR + 14);
      ctx.fillStyle = this.activeIndex() === i ? '#FFD60A' : '#6A7487';
      ctx.fillText(items[i].label.slice(0, 4).toUpperCase(), lx, ly);
    }

    // Neutral benchmark polygon (subtle cyan)
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const angle = coords[i].angle;
      const bx = cx + Math.cos(angle) * maxR * 0.52;
      const by = cy + Math.sin(angle) * maxR * 0.52;
      if (i === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing allocation envelope
    const fillGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR);
    fillGrad.addColorStop(0, 'rgba(255, 214, 10, 0.32)');
    fillGrad.addColorStop(0.55, 'rgba(255, 138, 0, 0.16)');
    fillGrad.addColorStop(1, 'rgba(255, 59, 48, 0.08)');

    ctx.beginPath();
    for (let i = 0; i < coords.length; i++) {
      if (i === 0) ctx.moveTo(coords[i].x, coords[i].y);
      else ctx.lineTo(coords[i].x, coords[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = fillGrad;
    ctx.fill();

    const strokeGrad = ctx.createLinearGradient(cx - maxR, cy - maxR, cx + maxR, cy + maxR);
    strokeGrad.addColorStop(0, '#FF3B30');
    strokeGrad.addColorStop(0.5, '#FF8A00');
    strokeGrad.addColorStop(1, '#FFD60A');
    ctx.strokeStyle = strokeGrad;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Glowing active data nodes
    for (let i = 0; i < coords.length; i++) {
      const pt = coords[i];
      const isFocused = this.activeIndex() === i;
      const glowR = isFocused ? 18 : 10;
      const nodeGlow = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, glowR);
      nodeGlow.addColorStop(0, isFocused ? 'rgba(255, 214, 10, 0.85)' : 'rgba(255, 138, 0, 0.45)');
      nodeGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = nodeGlow;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isFocused ? '#FFD60A' : this.accentForIndex(i);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isFocused ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
