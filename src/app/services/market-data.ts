import { Injectable, OnDestroy, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type AssetSector = 'Equities' | 'Crypto' | 'Indices' | 'Commodities';
export type Timeframe = '1H' | '1D' | '1W' | '1M' | '1Y';
export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'MARKET' | 'LIMIT';

export interface CandlePoint {
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  benchmark: number;
  volatility: number;
}

export interface MarketInstrument {
  symbol: string;
  name: string;
  sector: AssetSector;
  price: number;
  openPrice: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  volatility: number;
  decimals: number;
  sparkline: number[];
  series: Record<Timeframe, CandlePoint[]>;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
  depthPct: number;
}

export interface ExecutionFill {
  id: string;
  time: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  price: number;
  notional: number;
  venue: string;
  isUserOrder?: boolean;
}

export interface PositionRecord {
  symbol: string;
  quantity: number;
  avgEntry: number;
}

export interface EnrichedPosition extends PositionRecord {
  name: string;
  sector: AssetSector;
  markPrice: number;
  decimals: number;
  marketValue: number;
  costBasis: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  weightPct: number;
}

export interface OrderRequest {
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  limitPrice?: number;
}

export interface OrderConfirmation {
  id: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  fillPrice: number;
  notional: number;
  timestamp: string;
}

function createSeededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generateSeries(
  basePrice: number,
  annualVol: number,
  seed: number,
  trendBias: number
): Record<Timeframe, CandlePoint[]> {
  const rand = createSeededRandom(seed);
  const timeframes: Timeframe[] = ['1H', '1D', '1W', '1M', '1Y'];
  const result = {} as Record<Timeframe, CandlePoint[]>;

  const configs: Record<Timeframe, { count: number; stepVol: number; prefix: string }> = {
    '1H': { count: 48, stepVol: annualVol * 0.0045, prefix: 'm' },
    '1D': { count: 56, stepVol: annualVol * 0.011, prefix: 'h' },
    '1W': { count: 56, stepVol: annualVol * 0.022, prefix: 'd' },
    '1M': { count: 60, stepVol: annualVol * 0.036, prefix: 'D' },
    '1Y': { count: 64, stepVol: annualVol * 0.068, prefix: 'W' },
  };

  for (const tf of timeframes) {
    const cfg = configs[tf];
    const points: CandlePoint[] = [];
    // Walk backwards from basePrice so final candle closes right at basePrice
    const closes: number[] = new Array(cfg.count);
    closes[cfg.count - 1] = basePrice;

    for (let i = cfg.count - 2; i >= 0; i--) {
      const shock = (rand() - 0.5) * 2 * cfg.stepVol;
      const drift = trendBias * cfg.stepVol * 0.14;
      closes[i] = Math.max(basePrice * 0.25, closes[i + 1] / (1 + shock + drift));
    }

    let bench = 100;
    for (let i = 0; i < cfg.count; i++) {
      const open = i === 0 ? closes[0] * (1 + (rand() - 0.5) * cfg.stepVol * 0.4) : closes[i - 1];
      const close = closes[i];
      const wickUp = Math.abs(rand() * cfg.stepVol * 0.75) * Math.max(open, close);
      const wickDown = Math.abs(rand() * cfg.stepVol * 0.75) * Math.min(open, close);
      const high = Math.max(open, close) + wickUp;
      const low = Math.max(0.01, Math.min(open, close) - wickDown);
      const volBase = 1200 + rand() * 8800;
      const moveRatio = Math.abs(close - open) / Math.max(0.0001, open);
      const volume = Math.round(volBase * (1 + moveRatio * 65));

      bench = bench * (1 + (rand() - 0.48) * cfg.stepVol * 0.65);

      let label = '';
      if (tf === '1H') {
        const minsAgo = (cfg.count - 1 - i) * 1.25;
        label = minsAgo === 0 ? 'NOW' : `-${Math.round(minsAgo)}m`;
      } else if (tf === '1D') {
        const hour = Math.floor((i / cfg.count) * 24);
        const min = Math.floor(((i / cfg.count) * 24 - hour) * 60);
        label = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      } else if (tf === '1W') {
        const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        label = `${days[Math.floor((i / cfg.count) * 7)]} ${String((i * 3) % 24).padStart(2, '0')}h`;
      } else if (tf === '1M') {
        label = `Day ${i + 1}`;
      } else {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        label = `${months[Math.floor((i / cfg.count) * 12)]} W${(i % 4) + 1}`;
      }

      const realizedVol = Math.max(
        6,
        Math.min(96, annualVol * 100 * (0.72 + Math.sin(i * 0.24) * 0.18 + rand() * 0.28))
      );

      points.push({
        label,
        open,
        high,
        low,
        close,
        volume,
        benchmark: (bench / 100) * closes[0],
        volatility: realizedVol,
      });
    }

    result[tf] = points;
  }

  return result;
}

function buildInitialInstruments(): MarketInstrument[] {
  const specs: {
    symbol: string;
    name: string;
    sector: AssetSector;
    price: number;
    changePct: number;
    volume24h: number;
    volatility: number;
    decimals: number;
    seed: number;
    trend: number;
  }[] = [
    {
      symbol: 'NVDA',
      name: 'NVIDIA Corp.',
      sector: 'Equities',
      price: 148.62,
      changePct: 3.84,
      volume24h: 64_820_000,
      volatility: 0.44,
      decimals: 2,
      seed: 101,
      trend: 1.2,
    },
    {
      symbol: 'BTC-USD',
      name: 'Bitcoin Spot',
      sector: 'Crypto',
      price: 97_420.5,
      changePct: 4.16,
      volume24h: 38_410_000_000,
      volatility: 0.58,
      decimals: 2,
      seed: 202,
      trend: 1.35,
    },
    {
      symbol: 'SPX',
      name: 'S&P 500 Index',
      sector: 'Indices',
      price: 6_118.4,
      changePct: 0.82,
      volume24h: 4_120_000_000,
      volatility: 0.15,
      decimals: 2,
      seed: 303,
      trend: 0.65,
    },
    {
      symbol: 'ETH-USD',
      name: 'Ethereum Spot',
      sector: 'Crypto',
      price: 3_684.25,
      changePct: -1.24,
      volume24h: 19_250_000_000,
      volatility: 0.62,
      decimals: 2,
      seed: 404,
      trend: -0.45,
    },
    {
      symbol: 'NDX',
      name: 'Nasdaq 100',
      sector: 'Indices',
      price: 21_742.8,
      changePct: 1.46,
      volume24h: 2_890_000_000,
      volatility: 0.21,
      decimals: 2,
      seed: 505,
      trend: 0.9,
    },
    {
      symbol: 'TSLA',
      name: 'Tesla Inc.',
      sector: 'Equities',
      price: 342.18,
      changePct: -2.18,
      volume24h: 82_150_000,
      volatility: 0.56,
      decimals: 2,
      seed: 606,
      trend: -0.6,
    },
    {
      symbol: 'SOL-USD',
      name: 'Solana Spot',
      sector: 'Crypto',
      price: 238.94,
      changePct: 6.42,
      volume24h: 6_410_000_000,
      volatility: 0.74,
      decimals: 2,
      seed: 707,
      trend: 1.6,
    },
    {
      symbol: 'XAU-USD',
      name: 'Gold Spot Troy Oz',
      sector: 'Commodities',
      price: 2_748.6,
      changePct: 0.54,
      volume24h: 14_820_000_000,
      volatility: 0.14,
      decimals: 2,
      seed: 808,
      trend: 0.5,
    },
    {
      symbol: 'AMD',
      name: 'Advanced Micro Devices',
      sector: 'Equities',
      price: 164.35,
      changePct: 2.31,
      volume24h: 41_900_000,
      volatility: 0.42,
      decimals: 2,
      seed: 909,
      trend: 0.8,
    },
    {
      symbol: 'WTI',
      name: 'Crude Oil WTI',
      sector: 'Commodities',
      price: 71.48,
      changePct: -0.92,
      volume24h: 890_000_000,
      volatility: 0.29,
      decimals: 2,
      seed: 1010,
      trend: -0.3,
    },
  ];

  return specs.map((spec) => {
    const openPrice = spec.price / (1 + spec.changePct / 100);
    const series = generateSeries(spec.price, spec.volatility, spec.seed, spec.trend);
    const dayPoints = series['1D'];
    const high24h = Math.max(...dayPoints.map((p) => p.high), spec.price);
    const low24h = Math.min(...dayPoints.map((p) => p.low), spec.price);
    const sparkline = dayPoints.slice(-28).map((p) => p.close);

    return {
      symbol: spec.symbol,
      name: spec.name,
      sector: spec.sector,
      price: spec.price,
      openPrice,
      high24h,
      low24h,
      volume24h: spec.volume24h,
      volatility: spec.volatility,
      decimals: spec.decimals,
      sparkline,
      series,
    };
  });
}

function formatClockTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

const VENUES = ['AXON-X', 'ARCA', 'CME-G', 'CBOE', 'COINB'];

@Injectable({ providedIn: 'root' })
export class MarketData implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private tickHandle: ReturnType<typeof setInterval> | null = null;
  private fillCounter = 1040;

  readonly instruments = signal<MarketInstrument[]>(buildInitialInstruments());
  readonly selectedSymbol = signal<string>('NVDA');
  readonly timeframe = signal<Timeframe>('1D');
  readonly streamLive = signal<boolean>(true);
  readonly cashBalance = signal<number>(184_620.4);
  readonly positions = signal<PositionRecord[]>([
    { symbol: 'NVDA', quantity: 1450, avgEntry: 132.4 },
    { symbol: 'BTC-USD', quantity: 2.85, avgEntry: 89_140.0 },
    { symbol: 'ETH-USD', quantity: 34.0, avgEntry: 3_760.5 },
    { symbol: 'SOL-USD', quantity: 420, avgEntry: 214.2 },
    { symbol: 'XAU-USD', quantity: 38, avgEntry: 2_692.1 },
    { symbol: 'AMD', quantity: 620, avgEntry: 158.9 },
  ]);

  readonly executionTape = signal<ExecutionFill[]>([
    {
      id: 'EX-1039',
      time: '14:28:11.402',
      symbol: 'NVDA',
      side: 'BUY',
      quantity: 420,
      price: 148.62,
      notional: 62_420.4,
      venue: 'AXON-X',
    },
    {
      id: 'EX-1038',
      time: '14:28:09.884',
      symbol: 'BTC-USD',
      side: 'BUY',
      quantity: 0.85,
      price: 97_418.2,
      notional: 82_805.47,
      venue: 'COINB',
    },
    {
      id: 'EX-1037',
      time: '14:28:07.115',
      symbol: 'ETH-USD',
      side: 'SELL',
      quantity: 14.5,
      price: 3_684.6,
      notional: 53_426.7,
      venue: 'AXON-X',
    },
    {
      id: 'EX-1036',
      time: '14:28:04.519',
      symbol: 'SOL-USD',
      side: 'BUY',
      quantity: 280,
      price: 238.91,
      notional: 66_894.8,
      venue: 'COINB',
    },
    {
      id: 'EX-1035',
      time: '14:28:01.942',
      symbol: 'TSLA',
      side: 'SELL',
      quantity: 190,
      price: 342.24,
      notional: 65_025.6,
      venue: 'ARCA',
    },
    {
      id: 'EX-1034',
      time: '14:27:58.610',
      symbol: 'NVDA',
      side: 'BUY',
      quantity: 600,
      price: 148.58,
      notional: 89_148.0,
      venue: 'CBOE',
    },
    {
      id: 'EX-1033',
      time: '14:27:55.128',
      symbol: 'XAU-USD',
      side: 'BUY',
      quantity: 18,
      price: 2_748.5,
      notional: 49_473.0,
      venue: 'CME-G',
    },
    {
      id: 'EX-1032',
      time: '14:27:52.004',
      symbol: 'AMD',
      side: 'BUY',
      quantity: 310,
      price: 164.32,
      notional: 50_939.2,
      venue: 'ARCA',
    },
  ]);

  readonly bookJitterSeed = signal<number>(1);

  readonly activeInstrument = computed(() => {
    const sym = this.selectedSymbol();
    const list = this.instruments();
    return list.find((i) => i.symbol === sym) ?? list[0];
  });

  readonly activeSeries = computed(() => {
    return this.activeInstrument().series[this.timeframe()];
  });

  readonly activeChange = computed(() => {
    const inst = this.activeInstrument();
    const delta = inst.price - inst.openPrice;
    const pct = (delta / Math.max(0.0001, inst.openPrice)) * 100;
    return { delta, pct };
  });

  readonly orderBook = computed(() => {
    const inst = this.activeInstrument();
    const jitter = this.bookJitterSeed();
    const tick = inst.price > 10_000 ? 4.5 : inst.price > 1_000 ? 0.5 : inst.price > 100 ? 0.04 : 0.02;

    const asks: OrderBookLevel[] = [];
    const bids: OrderBookLevel[] = [];
    let askCum = 0;
    let bidCum = 0;

    for (let i = 0; i < 8; i++) {
      const waveA = Math.sin(jitter * 0.7 + i * 1.9 + inst.price * 0.01) * 0.35 + 1;
      const waveB = Math.cos(jitter * 0.65 + i * 2.1 + inst.price * 0.01) * 0.35 + 1;

      const baseSize = inst.price > 10_000 ? 1.8 : inst.price > 1_000 ? 14 : 340;
      const askSize = Number((baseSize * (0.45 + i * 0.24) * waveA).toFixed(inst.price > 10_000 ? 3 : 1));
      const bidSize = Number((baseSize * (0.48 + i * 0.26) * waveB).toFixed(inst.price > 10_000 ? 3 : 1));

      askCum += askSize;
      bidCum += bidSize;

      asks.push({
        price: Number((inst.price + tick * (i + 0.5)).toFixed(inst.decimals)),
        size: askSize,
        total: Number(askCum.toFixed(inst.price > 10_000 ? 3 : 1)),
        depthPct: 0,
      });

      bids.push({
        price: Number((inst.price - tick * (i + 0.5)).toFixed(inst.decimals)),
        size: bidSize,
        total: Number(bidCum.toFixed(inst.price > 10_000 ? 3 : 1)),
        depthPct: 0,
      });
    }

    const maxTotal = Math.max(askCum, bidCum, 1);
    for (const row of asks) row.depthPct = Math.min(100, (row.total / maxTotal) * 100);
    for (const row of bids) row.depthPct = Math.min(100, (row.total / maxTotal) * 100);

    const spread = asks[0].price - bids[0].price;
    const spreadBps = (spread / inst.price) * 10_000;
    const bidRatio = Math.round((bidCum / (bidCum + askCum)) * 100);

    return {
      asks: [...asks].reverse(),
      bids,
      spread,
      spreadBps,
      bidRatio,
      askRatio: 100 - bidRatio,
    };
  });

  readonly enrichedPositions = computed<EnrichedPosition[]>(() => {
    const instMap = new Map(this.instruments().map((i) => [i.symbol, i]));
    const raw = this.positions();
    const cash = this.cashBalance();

    const provisional = raw.map((pos) => {
      const inst = instMap.get(pos.symbol);
      const markPrice = inst ? inst.price : pos.avgEntry;
      const marketValue = pos.quantity * markPrice;
      const costBasis = pos.quantity * pos.avgEntry;
      const unrealizedPnl = marketValue - costBasis;
      const unrealizedPnlPct = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0;
      return {
        ...pos,
        name: inst?.name ?? pos.symbol,
        sector: inst?.sector ?? 'Equities',
        markPrice,
        decimals: inst?.decimals ?? 2,
        marketValue,
        costBasis,
        unrealizedPnl,
        unrealizedPnlPct,
        weightPct: 0,
      };
    });

    const totalEquity = provisional.reduce((acc, p) => acc + p.marketValue, 0) + cash;
    return provisional
      .map((p) => ({
        ...p,
        weightPct: totalEquity > 0 ? (p.marketValue / totalEquity) * 100 : 0,
      }))
      .sort((a, b) => b.marketValue - a.marketValue);
  });

  readonly portfolioSummary = computed(() => {
    const positions = this.enrichedPositions();
    const cash = this.cashBalance();
    const invested = positions.reduce((sum, p) => sum + p.marketValue, 0);
    const totalEquity = invested + cash;
    const totalUnrealized = positions.reduce((sum, p) => sum + p.unrealizedPnl, 0);
    const totalCost = positions.reduce((sum, p) => sum + p.costBasis, 0);
    const totalReturnPct = totalCost > 0 ? (totalUnrealized / totalCost) * 100 : 0;

    // Sector weights for radar visualizer
    const sectorTotals: Record<AssetSector | 'Cash', number> = {
      Equities: 0,
      Crypto: 0,
      Indices: 0,
      Commodities: 0,
      Cash: cash,
    };
    for (const p of positions) {
      sectorTotals[p.sector] += p.marketValue;
    }

    const sectorAllocations = (Object.keys(sectorTotals) as (AssetSector | 'Cash')[]).map((label) => ({
      label,
      value: sectorTotals[label],
      pct: totalEquity > 0 ? (sectorTotals[label] / totalEquity) * 100 : 0,
    }));

    return {
      totalEquity,
      invested,
      cash,
      totalUnrealized,
      totalReturnPct,
      sharpeRatio: 2.48,
      var95: totalEquity * 0.0184,
      grossExposurePct: totalEquity > 0 ? (invested / totalEquity) * 100 : 0,
      sectorAllocations,
    };
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.startLiveEngine();
    }
  }

  ngOnDestroy(): void {
    if (this.tickHandle !== null) {
      clearInterval(this.tickHandle);
    }
  }

  selectSymbol(symbol: string): void {
    this.selectedSymbol.set(symbol);
  }

  setTimeframe(tf: Timeframe): void {
    this.timeframe.set(tf);
  }

  toggleStream(): void {
    this.streamLive.update((v) => !v);
  }

  submitOrder(req: OrderRequest): { ok: true; confirmation: OrderConfirmation } | { ok: false; error: string } {
    const inst = this.instruments().find((i) => i.symbol === req.symbol);
    if (!inst) {
      return { ok: false, error: 'Instrument not found.' };
    }
    if (!Number.isFinite(req.quantity) || req.quantity <= 0) {
      return { ok: false, error: 'Quantity must be greater than zero.' };
    }

    const fillPrice =
      req.type === 'LIMIT' && req.limitPrice && req.limitPrice > 0 ? req.limitPrice : inst.price;
    const notional = req.quantity * fillPrice;

    if (req.side === 'BUY') {
      if (notional > this.cashBalance()) {
        return {
          ok: false,
          error: `Insufficient buying power. Available cash: $${this.cashBalance().toLocaleString('en-US', {
            maximumFractionDigits: 2,
          })}.`,
        };
      }
      this.cashBalance.update((c) => c - notional);
      this.positions.update((list) => {
        const idx = list.findIndex((p) => p.symbol === req.symbol);
        if (idx === -1) {
          return [...list, { symbol: req.symbol, quantity: req.quantity, avgEntry: fillPrice }];
        }
        const existing = list[idx];
        const newQty = existing.quantity + req.quantity;
        const newAvg = (existing.quantity * existing.avgEntry + notional) / newQty;
        const updated = [...list];
        updated[idx] = { ...existing, quantity: Number(newQty.toFixed(4)), avgEntry: newAvg };
        return updated;
      });
    } else {
      const existing = this.positions().find((p) => p.symbol === req.symbol);
      if (!existing || existing.quantity < req.quantity) {
        return {
          ok: false,
          error: `Insufficient ${req.symbol} holdings to sell ${req.quantity}.`,
        };
      }
      this.cashBalance.update((c) => c + notional);
      this.positions.update((list) => {
        const remaining = Number((existing.quantity - req.quantity).toFixed(4));
        if (remaining <= 0.0001) {
          return list.filter((p) => p.symbol !== req.symbol);
        }
        return list.map((p) => (p.symbol === req.symbol ? { ...p, quantity: remaining } : p));
      });
    }

    const id = `EX-${++this.fillCounter}`;
    const timestamp = formatClockTime(new Date());
    const fill: ExecutionFill = {
      id,
      time: timestamp,
      symbol: req.symbol,
      side: req.side,
      quantity: req.quantity,
      price: fillPrice,
      notional,
      venue: 'AXON-X',
      isUserOrder: true,
    };

    this.executionTape.update((tape) => [fill, ...tape].slice(0, 32));

    return {
      ok: true,
      confirmation: {
        id,
        symbol: req.symbol,
        side: req.side,
        quantity: req.quantity,
        fillPrice,
        notional,
        timestamp,
      },
    };
  }

  closePosition(symbol: string): void {
    const existing = this.positions().find((p) => p.symbol === symbol);
    if (!existing) return;
    this.submitOrder({
      symbol,
      side: 'SELL',
      type: 'MARKET',
      quantity: existing.quantity,
    });
  }

  private startLiveEngine(): void {
    this.tickHandle = setInterval(() => {
      if (!this.streamLive()) return;

      const updatedList = this.instruments().map((inst) => {
        const microVol = inst.volatility * 0.0024;
        const deltaPct = (Math.random() - 0.492) * microVol;
        const nextPrice = Number(Math.max(0.05, inst.price * (1 + deltaPct)).toFixed(inst.decimals));
        const nextSpark = [...inst.sparkline.slice(1), nextPrice];

        // Update latest candle in 1H and 1D so active chart breathes subtly
        const nextSeries = { ...inst.series };
        for (const tf of ['1H', '1D'] as Timeframe[]) {
          const arr = [...nextSeries[tf]];
          const last = { ...arr[arr.length - 1] };
          last.close = nextPrice;
          last.high = Math.max(last.high, nextPrice);
          last.low = Math.min(last.low, nextPrice);
          last.volume += Math.round(Math.random() * 140);
          arr[arr.length - 1] = last;
          nextSeries[tf] = arr;
        }

        return {
          ...inst,
          price: nextPrice,
          high24h: Math.max(inst.high24h, nextPrice),
          low24h: Math.min(inst.low24h, nextPrice),
          sparkline: nextSpark,
          series: nextSeries,
        };
      });

      this.instruments.set(updatedList);
      this.bookJitterSeed.update((n) => n + 1);

      // Push a fresh realistic fill to the execution tape
      const pick =
        Math.random() < 0.45
          ? updatedList.find((i) => i.symbol === this.selectedSymbol()) ?? updatedList[0]
          : updatedList[Math.floor(Math.random() * updatedList.length)];
      const side: OrderSide = Math.random() > 0.46 ? 'BUY' : 'SELL';
      const rawQty =
        pick.price > 10_000
          ? Number((0.15 + Math.random() * 1.45).toFixed(3))
          : pick.price > 1_000
            ? Number((2 + Math.random() * 24).toFixed(2))
            : Math.round(45 + Math.random() * 480);

      const newFill: ExecutionFill = {
        id: `EX-${++this.fillCounter}`,
        time: formatClockTime(new Date()),
        symbol: pick.symbol,
        side,
        quantity: rawQty,
        price: pick.price,
        notional: rawQty * pick.price,
        venue: VENUES[Math.floor(Math.random() * VENUES.length)],
      };

      this.executionTape.update((tape) => [newFill, ...tape].slice(0, 32));
    }, 1250);
  }
}
