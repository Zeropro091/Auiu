import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-sparkline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + width() + ' ' + height()"
      class="block overflow-visible"
      [style.width.px]="width()"
      [style.height.px]="height()"
      aria-hidden="true"
    >
      <path
        [attr.d]="pathData()"
        fill="none"
        [attr.stroke]="strokeColor()"
        stroke-width="1.35"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      @if (endPoint(); as end) {
        <circle
          [attr.cx]="end.x"
          [attr.cy]="end.y"
          r="2"
          [attr.fill]="strokeColor()"
        />
      }
    </svg>
  `,
})
export class Sparkline {
  readonly values = input.required<number[]>();
  readonly positive = input<boolean>(true);
  readonly width = input<number>(76);
  readonly height = input<number>(22);

  readonly strokeColor = computed(() => (this.positive() ? '#00E676' : '#FF453A'));

  readonly coords = computed(() => {
    const vals = this.values();
    if (vals.length < 2) return [];
    const w = this.width();
    const h = this.height();
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(0.0001, max - min);
    const padY = 3;
    const usableH = Math.max(2, h - padY * 2);

    return vals.map((v, idx) => ({
      x: Number(((idx / (vals.length - 1)) * (w - 4) + 1).toFixed(2)),
      y: Number((padY + (1 - (v - min) / span) * usableH).toFixed(2)),
    }));
  });

  readonly pathData = computed(() => {
    const pts = this.coords();
    if (pts.length === 0) return '';
    return pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x},${pt.y}`).join(' ');
  });

  readonly endPoint = computed(() => {
    const pts = this.coords();
    return pts.length > 0 ? pts[pts.length - 1] : null;
  });
}
