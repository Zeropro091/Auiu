import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';

interface VortexParticle {
  angle: number;
  radius: number;
  maxRadius: number;
  radialSpeed: number;
  angularSpeed: number;
  hueBand: 0 | 1 | 2; // 0: emerald green, 1: metallic gold, 2: emerald-gold blend
  lineWidth: number;
  alpha: number;
  swirlDir: number;
  history: { x: number; y: number }[];
  maxTrail: number;
}

@Component({
  selector: 'app-singularity-splash',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onKeyDown($event)',
  },
  template: `
    <section
      class="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#FFFFFF] select-none transition-opacity duration-500"
      [class.opacity-0]="isExiting()"
      [class.pointer-events-none]="isExiting()"
      (pointermove)="onPointerMove($event)"
      aria-label="Axon.Terminal Welcome Screen"
    >
      <!-- Full-bleed Canvas Particle Singularity -->
      <canvas
        #singularityCanvas
        class="absolute inset-0 h-full w-full block"
        aria-hidden="true"
      ></canvas>

      <!-- Subtle luminous edge vignette to frame crisp white outer depth -->
      <div
        class="pointer-events-none absolute inset-0"
        style="background: radial-gradient(circle at center, transparent 36%, rgba(255, 255, 255, 0.55) 84%, #FFFFFF 100%);"
        aria-hidden="true"
      ></div>

      <!-- Minimalist Centered Typography Overlay (No navbar, no clutter) -->
      <div class="relative z-10 flex flex-col items-center justify-center px-6 text-center">
        <div
          class="pointer-events-none absolute -inset-x-24 -inset-y-16 rounded-full"
          style="background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.86) 0%, rgba(255, 255, 255, 0.52) 52%, transparent 78%);"
          aria-hidden="true"
        ></div>

        <h1
          class="relative font-display text-5xl sm:text-6xl md:text-7xl font-light tracking-[-0.02em] text-[#0B1612]"
          style="text-shadow: 0 2px 24px rgba(255, 255, 255, 0.96), 0 0 36px rgba(212, 175, 55, 0.18);"
        >
          <span>{{ typedGreeting() }}</span>
          <span
            class="axon-caret ml-0.5 inline-block h-[0.82em] w-[1.5px] translate-y-[0.06em] bg-[#059669] align-baseline"
            aria-hidden="true"
          ></span>
        </h1>

        <p
          class="relative mt-5 text-[11px] sm:text-xs font-medium uppercase tracking-[0.34em] text-[#354B43] transition-opacity duration-700"
          [class.opacity-0]="!subtitleVisible()"
          [class.opacity-100]="subtitleVisible()"
          style="text-shadow: 0 1px 14px rgba(255, 255, 255, 0.95);"
        >
          AXON.TERMINAL &middot; QUANTITATIVE INTELLIGENCE INTERFACE
        </p>

        <div
          class="relative mt-11 transition-all duration-700"
          [class.opacity-0]="!actionVisible()"
          [class.translate-y-2]="!actionVisible()"
          [class.opacity-100]="actionVisible()"
          [class.translate-y-0]="actionVisible()"
        >
          <button
            type="button"
            (click)="triggerEnter()"
            class="group inline-flex items-center gap-3 rounded-full border border-[#059669]/30 bg-white/85 px-7 py-3 text-xs font-medium uppercase tracking-[0.26em] text-[#0B1612] backdrop-blur-md transition-all duration-200 hover:border-[#C99700] hover:bg-white hover:text-[#047857] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] whitespace-nowrap shrink-0 cursor-pointer"
            style="box-shadow: 0 8px 30px rgba(5, 150, 105, 0.10), 0 2px 10px rgba(212, 175, 55, 0.12);"
          >
            <span>Enter Terminal</span>
            <mat-icon
              class="!h-4 !w-4 !text-[16px] text-[#C99700] transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            >
              arrow_forward
            </mat-icon>
          </button>
        </div>
      </div>
    </section>
  `,
})
export class SingularitySplash implements AfterViewInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('singularityCanvas');

  readonly enterTerminal = output<void>();

  readonly typedGreeting = signal('');
  readonly subtitleVisible = signal(false);
  readonly actionVisible = signal(false);
  readonly isExiting = signal(false);

  private readonly fullGreeting = 'Welcome, Will.';
  private rafId: number | null = null;
  private typeTimer: ReturnType<typeof setTimeout> | null = null;
  private exitTimer: ReturnType<typeof setTimeout> | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private particles: VortexParticle[] = [];
  private width = 1440;
  private height = 900;
  private dpr = 1;
  private time = 0;
  private warpBoost = 1;
  private targetOffsetX = 0;
  private targetOffsetY = 0;
  private offsetX = 0;
  private offsetY = 0;
  private prefersReducedMotion = false;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.typedGreeting.set(this.fullGreeting);
      this.subtitleVisible.set(true);
      this.actionVisible.set(true);
      return;
    }

    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.startTypingSequence();
    this.initCanvas();
  }

  ngOnDestroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    if (this.typeTimer !== null) {
      clearTimeout(this.typeTimer);
    }
    if (this.exitTimer !== null) {
      clearTimeout(this.exitTimer);
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
  }

  onPointerMove(event: PointerEvent): void {
    if (this.prefersReducedMotion) return;
    const nx = event.clientX / Math.max(1, this.width) - 0.5;
    const ny = event.clientY / Math.max(1, this.height) - 0.5;
    this.targetOffsetX = nx * 28;
    this.targetOffsetY = ny * 22;
  }

  onKeyDown(event: KeyboardEvent): void {
    if ((event.key === 'Enter' || event.key === ' ') && !this.isExiting()) {
      const target = event.target as HTMLElement | null;
      if (target && target.tagName !== 'BUTTON') {
        event.preventDefault();
        this.triggerEnter();
      }
    }
  }

  triggerEnter(): void {
    if (this.isExiting()) return;
    this.warpBoost = 4.6;
    this.isExiting.set(true);
    this.exitTimer = setTimeout(() => {
      this.enterTerminal.emit();
    }, 460);
  }

  private startTypingSequence(): void {
    if (this.prefersReducedMotion) {
      this.typedGreeting.set(this.fullGreeting);
      this.subtitleVisible.set(true);
      this.actionVisible.set(true);
      return;
    }

    let index = 0;
    const typeNext = () => {
      if (index <= this.fullGreeting.length) {
        this.typedGreeting.set(this.fullGreeting.slice(0, index));
        const lastChar = this.fullGreeting[index - 1];
        index++;
        const delay = lastChar === ',' ? 260 : 72 + Math.random() * 26;
        this.typeTimer = setTimeout(typeNext, delay);
      } else {
        this.subtitleVisible.set(true);
        this.typeTimer = setTimeout(() => {
          this.actionVisible.set(true);
        }, 320);
      }
    };

    this.typeTimer = setTimeout(typeNext, 260);
  }

  private initCanvas(): void {
    const canvasEl = this.canvasRef()?.nativeElement;
    if (!canvasEl) return;

    const ctx = canvasEl.getContext('2d', { alpha: false });
    if (!ctx) return;

    const updateSize = () => {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      canvasEl.width = Math.floor(this.width * this.dpr);
      canvasEl.height = Math.floor(this.height * this.dpr);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    };

    updateSize();
    this.seedParticles();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        updateSize();
      });
      this.resizeObserver.observe(canvasEl);
    }

    if (this.prefersReducedMotion) {
      this.renderFrame(ctx, true);
      return;
    }

    const loop = () => {
      this.renderFrame(ctx, false);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private seedParticles(): void {
    const count = 480;
    const maxDim = Math.hypot(this.width, this.height) * 0.58;
    this.particles = [];
    for (let i = 0; i < count; i++) {
      this.particles.push(this.createParticle(maxDim, true));
    }
  }

  private createParticle(maxDim: number, randomProgress: boolean): VortexParticle {
    const maxR = maxDim * (0.62 + Math.random() * 0.52);
    const radius = randomProgress ? 18 + Math.random() * (maxR - 18) : maxR;
    const angle = Math.random() * Math.PI * 2;
    const roll = Math.random();
    const hueBand: 0 | 1 | 2 = roll < 0.36 ? 0 : roll < 0.78 ? 1 : 2;
    const particle: VortexParticle = {
      angle,
      radius,
      maxRadius: maxR,
      radialSpeed: 0.75 + Math.random() * 1.45,
      angularSpeed: 0.0085 + Math.random() * 0.013,
      hueBand,
      lineWidth: 0.7 + Math.random() * 1.55,
      alpha: 0.35 + Math.random() * 0.65,
      swirlDir: 1,
      history: [],
      maxTrail: 14 + Math.floor(Math.random() * 16),
    };

    // Pre-populate curved trail so frame 1 looks rich immediately
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const simR = radius;
    const simA = angle;
    const steps = randomProgress ? Math.min(10, particle.maxTrail) : 2;
    for (let s = steps; s >= 0; s--) {
      const backR = simR + s * particle.radialSpeed * 2.1;
      const backA = simA - s * particle.angularSpeed * 1.15;
      particle.history.push({
        x: cx + Math.cos(backA) * backR,
        y: cy + Math.sin(backA) * backR * 0.92,
      });
    }

    return particle;
  }

  private renderFrame(ctx: CanvasRenderingContext2D, staticOnly: boolean): void {
    this.time += 0.016;
    this.offsetX += (this.targetOffsetX - this.offsetX) * 0.06;
    this.offsetY += (this.targetOffsetY - this.offsetY) * 0.06;

    const w = this.width;
    const h = this.height;
    const cx = w * 0.5 + this.offsetX;
    const cy = h * 0.5 + this.offsetY;
    const maxDim = Math.hypot(w, h) * 0.58;

    // Pure white background base
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    // Soft ambient emerald & gold aura on white canvas
    const pulse = 1 + Math.sin(this.time * 1.6) * 0.045;
    const outerRadius = Math.min(w, h) * 0.45 * pulse;
    const outerGlow = ctx.createRadialGradient(cx, cy, 8, cx, cy, outerRadius);
    outerGlow.addColorStop(0, 'rgba(234, 179, 8, 0.22)');
    outerGlow.addColorStop(0.24, 'rgba(212, 175, 55, 0.13)');
    outerGlow.addColorStop(0.52, 'rgba(16, 185, 129, 0.08)');
    outerGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = outerGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.fill();

    // Update & render hundreds of curved converging emerald & gold light trails
    const warp = this.warpBoost;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];

      if (!staticOnly) {
        const proximity = Math.max(0, 1 - p.radius / p.maxRadius);
        // Gravitational acceleration inward + angular momentum swirl
        const inwardPull = p.radialSpeed * (1.1 + proximity * proximity * 6.8) * warp;
        const swirl = p.angularSpeed * (1 + proximity * 2.9) * (warp > 1 ? 1.4 : 1);

        p.radius -= inwardPull;
        p.angle += swirl * p.swirlDir;

        const px = cx + Math.cos(p.angle) * p.radius;
        const py = cy + Math.sin(p.angle) * p.radius * 0.92;
        p.history.push({ x: px, y: py });
        if (p.history.length > p.maxTrail) {
          p.history.shift();
        }

        if (p.radius <= 8) {
          // Respawn smoothly at outer perimeter
          const fresh = this.createParticle(maxDim, false);
          this.particles[i] = fresh;
          continue;
        }
      }

      const hist = p.history;
      if (hist.length < 2) continue;

      const tail = hist[0];
      const head = hist[hist.length - 1];
      const proximity = Math.max(0, Math.min(1, 1 - p.radius / p.maxRadius));

      // Fade smoothly in at perimeter and intensify near singularity core
      const edgeFade = Math.min(1, (p.maxRadius - p.radius) / 70);
      const coreFade = Math.min(1, p.radius / 26);
      const intensity = p.alpha * edgeFade * (0.4 + coreFade * 0.6) * (0.52 + proximity * 0.68);

      const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      if (p.hueBand === 0) {
        // Vibrant emerald -> deep jade green
        grad.addColorStop(0, 'rgba(16, 185, 129, 0)');
        grad.addColorStop(0.5, `rgba(16, 185, 129, ${(intensity * 0.68).toFixed(3)})`);
        grad.addColorStop(0.86, `rgba(5, 150, 105, ${(intensity * 0.9).toFixed(3)})`);
        grad.addColorStop(1, `rgba(4, 120, 87, ${Math.min(1, intensity).toFixed(3)})`);
      } else if (p.hueBand === 1) {
        // Radiant champagne gold -> rich burnished gold
        grad.addColorStop(0, 'rgba(234, 179, 8, 0)');
        grad.addColorStop(0.48, `rgba(212, 175, 55, ${(intensity * 0.72).toFixed(3)})`);
        grad.addColorStop(0.85, `rgba(202, 138, 4, ${(intensity * 0.92).toFixed(3)})`);
        grad.addColorStop(1, `rgba(180, 118, 8, ${Math.min(1, intensity).toFixed(3)})`);
      } else {
        // Dichroic emerald tail -> shimmering metallic gold head
        grad.addColorStop(0, 'rgba(16, 185, 129, 0)');
        grad.addColorStop(0.42, `rgba(16, 185, 129, ${(intensity * 0.62).toFixed(3)})`);
        grad.addColorStop(0.78, `rgba(212, 175, 55, ${(intensity * 0.88).toFixed(3)})`);
        grad.addColorStop(1, `rgba(234, 179, 8, ${Math.min(1, intensity).toFixed(3)})`);
      }

      ctx.beginPath();
      ctx.moveTo(hist[0].x, hist[0].y);
      for (let j = 1; j < hist.length - 1; j++) {
        const midX = (hist[j].x + hist[j + 1].x) * 0.5;
        const midY = (hist[j].y + hist[j + 1].y) * 0.5;
        ctx.quadraticCurveTo(hist[j].x, hist[j].y, midX, midY);
      }
      ctx.lineTo(head.x, head.y);

      ctx.strokeStyle = grad;
      ctx.lineWidth = p.lineWidth * (0.75 + proximity * 0.95);
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Luminous central singularity core (white-gold center with emerald-gold corona)
    const coreRadius = 128 * pulse * (warp > 1 ? 1.35 : 1);
    const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius);
    coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    coreGrad.addColorStop(0.24, 'rgba(255, 250, 230, 0.9)');
    coreGrad.addColorStop(0.48, 'rgba(234, 179, 8, 0.28)');
    coreGrad.addColorStop(0.74, 'rgba(16, 185, 129, 0.12)');
    coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
    ctx.fill();

    // Fine metallic gold & emerald horizontal shimmer across the core
    const flareW = Math.min(w * 0.46, 440) * pulse;
    const flareGrad = ctx.createLinearGradient(cx - flareW, cy, cx + flareW, cy);
    flareGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
    flareGrad.addColorStop(0.28, 'rgba(16, 185, 129, 0.16)');
    flareGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.45)');
    flareGrad.addColorStop(0.72, 'rgba(16, 185, 129, 0.16)');
    flareGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');

    ctx.fillStyle = flareGrad;
    ctx.fillRect(cx - flareW, cy - 1.25, flareW * 2, 2.5);
  }
}
