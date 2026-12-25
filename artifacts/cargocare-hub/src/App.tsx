import { type FormEvent, type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Download,
  Globe2,
  Headphones,
  Image as ImageIcon,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  Menu,
  PackageCheck,
  Plus,
  Play,
  Route as RouteIcon,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Truck,
  UploadCloud,
  Video as VideoIcon,
  UserRound,
  X,
} from 'lucide-react';
import {
  getGetCurrentAdminQueryKey,
  getGetShipmentQueryKey,
  getListShipmentsQueryKey,
  useCreateShipment,
  useGetCurrentAdmin,
  useGetShipment,
  useListShipments,
  useLoginAdmin,
  useLogoutAdmin,
  useUpdateShipment,
  type AuthSession,
  type Shipment,
  type ShipmentInput,
  type UpdateShipmentInput,
} from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();

type TrackingState = 'idle' | 'loading' | 'found' | 'error';
type ShipmentStatus = ShipmentInput['status'];
type ShipmentMedia = { name: string; type: string; dataUrl: string };
type AppShipment = Shipment & { media: ShipmentMedia[] };
type AppShipmentInput = ShipmentInput & { media: ShipmentMedia[] };
type AppUpdateShipmentInput = UpdateShipmentInput & { media: ShipmentMedia[] };

const statusLabels: Record<ShipmentStatus, string> = {
  created: 'Shipment created',
  collected: 'Collected',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
};

const googleMapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();

const shipmentStatuses: ShipmentStatus[] = ['created', 'collected', 'in_transit', 'out_for_delivery', 'delivered'];

const faqs = [
  ['How quickly will my tracking update?', 'Most movements appear within minutes of a scan. For linehaul shipments, we also share a reliable estimated arrival window so you are never left guessing.'],
  ['Can you handle fragile or temperature-sensitive freight?', 'Yes. Tell us what your shipment needs during a quote and we will match it to the right vehicle, handling plan, and monitoring level.'],
  ['What happens if plans change mid-route?', 'A real person picks up the thread. Our operations desk coordinates the next best move and keeps every stakeholder on the same page.'],
];

const heroSlides = [
  { src: '/delivery-road.svg', alt: 'Cargo truck moving a shipment on the highway', label: 'Road freight', detail: 'Tracked mile by mile' },
  { src: '/delivery-global.svg', alt: 'Global cargo network', label: 'Global freight', detail: 'Connected worldwide' },
  { src: '/delivery-handoff.svg', alt: 'Courier handing over parcels for delivery', label: 'Courier delivery', detail: 'Handled with care' },
];

function createTrackingNumber() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const suffix = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `CCH-${suffix}`;
}

function createShipmentForm(): ShipmentFormValues {
  return {
    trackingNumber: createTrackingNumber(),
    origin: '',
    destination: '',
    recipientName: '',
    serviceType: 'Dedicated delivery',
    status: 'created',
    currentLocation: '',
    estimatedDelivery: '',
    notes: '',
    media: [],
  };
}

type ShipmentFormValues = {
  trackingNumber: string;
  origin: string;
  destination: string;
  recipientName: string;
  serviceType: string;
  status: ShipmentStatus;
  currentLocation: string;
  estimatedDelivery: string;
  notes: string;
  media: ShipmentMedia[];
};

function AppMark({ light = false }: { light?: boolean }) {
  return (
    <span className={`inline-flex items-center ${light ? 'rounded-xl bg-[#f8f4ea] px-3 py-1.5' : ''}`} data-testid="brand-cargo-care">
      <img src="/cargo-care-logo.svg" alt="Cargo Care" className="h-auto w-[205px] object-contain sm:w-[225px]" />
    </span>
  );
}

function formatDate(value?: string | null, withTime = false) {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(date);
}

function escapeReceiptHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
}

function downloadTrackingReceipt(shipment: Shipment, code: string) {
  const receiptWindow = window.open('', '_blank');
  if (!receiptWindow) return;

  const rows = [
    ['Tracking number', code],
    ['Recipient', shipment.recipientName],
    ['Status', statusLabels[shipment.status]],
    ['Origin', shipment.origin],
    ['Destination', shipment.destination],
    ['Latest location', shipment.currentLocation],
    ['Estimated delivery', shipment.estimatedDelivery ? formatDate(shipment.estimatedDelivery, true) : 'Not set'],
  ].map(([label, value]) => `<tr><th>${escapeReceiptHtml(label)}</th><td>${escapeReceiptHtml(value)}</td></tr>`).join('');
  const history = shipment.events.length
    ? shipment.events.map((event) => `<li><strong>${escapeReceiptHtml(statusLabels[event.status])}</strong><span>${escapeReceiptHtml(event.location)}${event.note ? ` · ${escapeReceiptHtml(event.note)}` : ''}</span><time>${escapeReceiptHtml(formatDate(event.occurredAt, true))}</time></li>`).join('')
    : '<li>No tracking updates yet.</li>';
  const generatedAt = escapeReceiptHtml(formatDate(new Date().toISOString(), true));

  receiptWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Tracking receipt · ${escapeReceiptHtml(code)}</title><style>
    *{box-sizing:border-box}body{margin:0;padding:36px;background:#eef3f2;color:#172a40;font:14px/1.5 Arial,sans-serif}.receipt{max-width:760px;margin:auto;background:white;border:1px solid #cbdcdb;border-radius:18px;padding:36px}.brand{color:#087e9c;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}.title{margin:8px 0 4px;font-size:30px}.sub{color:#718187}.toolbar{display:flex;justify-content:flex-end;margin-bottom:20px}.button{border:0;border-radius:9px;background:#087e9c;color:white;padding:12px 16px;font-weight:bold;cursor:pointer}.code{margin:24px 0;padding:18px;border-radius:12px;background:#172a40;color:white}.code span{display:block;color:#b9cdd0;font-size:11px;text-transform:uppercase;letter-spacing:.12em}.code strong{display:block;margin-top:6px;font:700 21px monospace;letter-spacing:.08em}table{width:100%;border-collapse:collapse;margin:20px 0}th,td{padding:11px 8px;border-bottom:1px solid #e3e9e8;text-align:left;vertical-align:top}th{width:34%;color:#718187;font-size:11px;text-transform:uppercase;letter-spacing:.06em}h2{margin:26px 0 12px;font-size:18px}ul{list-style:none;margin:0;padding:0}li{display:grid;grid-template-columns:1fr auto;gap:3px 16px;padding:12px 0;border-bottom:1px solid #e3e9e8}li span{color:#526476}li time{grid-column:2;grid-row:1/3;color:#718187;font-size:11px;text-align:right}.footer{margin-top:24px;color:#718187;font-size:11px}@media print{body{padding:0;background:white}.receipt{max-width:none;border:0;border-radius:0;padding:0}.toolbar{display:none}}
  </style></head><body><main class="receipt"><div class="toolbar"><button class="button" onclick="window.print()">Print / Save as PDF</button></div><div class="brand">Cargo Care · Shipment receipt</div><h1 class="title">Tracking receipt</h1><div class="sub">Shipment status and tracking history</div><div class="code"><span>Tracking number</span><strong>${escapeReceiptHtml(code)}</strong></div><table>${rows}</table><h2>Tracking history</h2><ul>${history}</ul><div class="footer">Receipt generated ${generatedAt}. Use the tracking number above to check for the latest shipment updates.</div></main><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250))</script></body></html>`);
  receiptWindow.document.close();
}

function statusTone(status: ShipmentStatus) {
  if (status === 'delivered') return 'bg-[#d7eadb] text-[#2c6a47]';
  if (status === 'out_for_delivery') return 'bg-[#f6dfaa] text-[#825b13]';
  if (status === 'in_transit') return 'bg-[#cce7e3] text-[#075d74]';
  return 'bg-[#e6e4dc] text-[#526476]';
}

function isAuthSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== 'object') return false;
  const user = (value as { user?: unknown }).user;
  return Boolean(
    user &&
      typeof user === 'object' &&
      typeof (user as { username?: unknown }).username === 'string',
  );
}

function Home() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [heroSlide, setHeroSlide] = useState(0);
  const [trackingCode, setTrackingCode] = useState('');
  const [submittedTrackingCode, setSubmittedTrackingCode] = useState('');
  const [trackingState, setTrackingState] = useState<TrackingState>('idle');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [quoteSubmitted, setQuoteSubmitted] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  useEffect(() => {
    const timer = window.setInterval(() => setHeroSlide((slide) => (slide + 1) % heroSlides.length), 5200);
    return () => window.clearInterval(timer);
  }, []);
  const shipmentQuery = useGetShipment(submittedTrackingCode, {
    query: {
      enabled: Boolean(submittedTrackingCode),
      retry: false,
      refetchInterval: submittedTrackingCode ? 15000 : false,
      refetchIntervalInBackground: false,
      queryKey: getGetShipmentQueryKey(submittedTrackingCode),
    },
  });

  useEffect(() => {
    const elements = Array.from(document.querySelectorAll('.reveal'));
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add('is-visible')),
      { threshold: 0.12 },
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!submittedTrackingCode) setTrackingState('idle');
    else if (shipmentQuery.data) setTrackingState('found');
    else if (shipmentQuery.isFetching) setTrackingState('loading');
    else if (shipmentQuery.isError) setTrackingState('error');
  }, [shipmentQuery.data, shipmentQuery.isError, shipmentQuery.isFetching, submittedTrackingCode]);

  const handleTrack = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = trackingCode.trim().toUpperCase();
    if (!normalized) {
      setTrackingState('error');
      return;
    }
    setSubmittedTrackingCode(normalized);
    setTrackingState('loading');
  };

  const tryDemo = () => {
    setTrackingCode('CCH-284731');
    setSubmittedTrackingCode('CCH-284731');
    setTrackingState('loading');
  };

  const handleBarcodeDetected = (value: string) => {
    const normalized = value.trim().toUpperCase();
    if (!normalized) return;
    setScannerOpen(false);
    setTrackingCode(normalized);
    setSubmittedTrackingCode(normalized);
    setTrackingState('loading');
  };

  return (
    <div className="cargo-page min-h-[100dvh] text-[#172a40]">
      <div className="bg-[#172a40] px-5 py-2.5 text-center text-[11px] font-semibold tracking-[0.08em] text-[#dbeceb]" data-testid="status-network">
        Now serving every major US metro with dependable door-to-door delivery.
      </div>
      <header className="relative z-40 border-b border-[#d8e0df] bg-[#f8f4ea]/90 backdrop-blur-md">
        <nav className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-4 sm:px-8 lg:px-10" aria-label="Main navigation">
          <a href="#top" onClick={() => setMobileOpen(false)} data-testid="link-brand-home"><AppMark /></a>
          <div className="hidden items-center gap-8 md:flex">
            <a href="#tracking" className="text-sm font-semibold text-[#526476] transition-colors hover:text-[#087e9c]" data-testid="link-track-nav">Track a shipment</a>
            <a href="#services" className="text-sm font-semibold text-[#526476] transition-colors hover:text-[#087e9c]" data-testid="link-services-nav">What we move</a>
            <a href="#process" className="text-sm font-semibold text-[#526476] transition-colors hover:text-[#087e9c]" data-testid="link-process-nav">How it works</a>
          </div>
          <div className="hidden items-center gap-5 md:flex">
            <a href="#quote" className="group flex items-center gap-2 rounded-full bg-[#087e9c] px-5 py-3 text-sm font-extrabold text-[#f9f4e9] shadow-[0_7px_0_#065d74] transition-all hover:-translate-y-0.5 hover:shadow-[0_9px_0_#065d74] active:translate-y-1" data-testid="link-quote-nav">Get a quote <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></a>
          </div>
          <button type="button" className="rounded-lg p-2 text-[#172a40] md:hidden" onClick={() => setMobileOpen((open) => !open)} aria-label="Toggle navigation" data-testid="button-toggle-menu">
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </nav>
        {mobileOpen && (
          <div className="absolute left-0 right-0 top-full border-b border-[#d8e0df] bg-[#f8f4ea] px-5 pb-5 shadow-lg md:hidden">
            <div className="flex flex-col gap-1 pt-2">
              {[['Track a shipment', '#tracking', 'link-track-mobile'], ['What we move', '#services', 'link-services-mobile'], ['How it works', '#process', 'link-process-mobile']].map(([label, href, testId]) => (
                <a key={testId} href={href} onClick={() => setMobileOpen(false)} className="border-b border-[#d8e0df] py-3 text-sm font-bold text-[#526476]" data-testid={testId}>{label}</a>
              ))}
              <a href="#quote" onClick={() => setMobileOpen(false)} className="mt-3 flex items-center justify-center gap-2 rounded-full bg-[#087e9c] px-5 py-3 text-sm font-extrabold text-[#f9f4e9]" data-testid="link-quote-mobile">Get a quote <ArrowRight className="h-4 w-4" /></a>
            </div>
          </div>
        )}
      </header>

      <main id="top">
        <section className="hero-grid relative overflow-hidden border-b border-[#d8e0df]">
          <div className="mx-auto grid max-w-[1240px] gap-12 px-5 pb-20 pt-14 sm:px-8 sm:pt-20 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:gap-14 lg:px-10 lg:pb-28 lg:pt-24">
            <div className="hero-entrance">
              <div className="mb-6 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]"><span className="h-2 w-2 rounded-full bg-[#f6b13a]" /> Your freight, in good hands</div>
              <h1 className="font-display max-w-[610px] text-[3.35rem] font-bold leading-[0.98] tracking-[-0.065em] text-[#172a40] sm:text-6xl lg:text-[5.25rem]">The calm behind every <span className="text-[#087e9c]">delivery.</span></h1>
              <p className="mt-7 max-w-[510px] text-[17px] leading-8 text-[#526476] sm:text-lg">Cargo Care moves the things your business cannot do without — with clear updates, careful handling, and a team that answers when it matters.</p>
              <div className="mt-9 flex flex-col gap-4 sm:flex-row sm:items-center">
                <a href="#tracking" className="group flex w-fit items-center gap-3 rounded-full bg-[#f6b13a] px-6 py-4 text-sm font-extrabold text-[#172a40] shadow-[0_7px_0_#d88d1d] transition-all hover:-translate-y-0.5 hover:shadow-[0_9px_0_#d88d1d] active:translate-y-1" data-testid="link-track-hero">Track your shipment <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></a>
                <a href="#process" className="group flex w-fit items-center gap-2 px-1 py-3 text-sm font-bold text-[#172a40]" data-testid="link-process-hero">See how we work <ChevronRight className="h-4 w-4 text-[#087e9c] transition-transform group-hover:translate-x-1" /></a>
              </div>
              <div className="mt-12 flex items-center gap-4 border-t border-[#d8e0df] pt-5">
                <div className="flex -space-x-2">{['JR', 'AM', 'SL'].map((initials, index) => <span key={initials} className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#f8f4ea] text-[10px] font-extrabold ${index === 1 ? 'bg-[#a9d7d6]' : index === 2 ? 'bg-[#f6b13a]' : 'bg-[#c5d1da]'}`} data-testid={`avatar-operator-${index}`}>{initials}</span>)}</div>
                <p className="text-xs leading-5 text-[#526476]"><span className="font-extrabold text-[#172a40]">Real people, on call.</span><br />Our operations desk is here 24/7.</p>
              </div>
            </div>
            <div className="hero-entrance-delay relative">
              <div className="absolute -right-3 -top-4 z-10 rounded-2xl border border-[#d8e0df] bg-[#f8f4ea] px-4 py-3 shadow-soft sm:right-5 sm:-top-6"><div className="flex items-center gap-2 text-xs font-bold text-[#087e9c]"><span className="relative flex h-2.5 w-2.5"><span className="status-pulse absolute inset-0 rounded-full bg-[#f6b13a]" /><span className="relative h-2.5 w-2.5 rounded-full bg-[#f6b13a]" /></span> Live route visibility</div></div>
              <div className="overflow-hidden rounded-[26px] border border-[#c8d9d9] bg-[#d9eef0] shadow-lift">
                <div className="relative h-[275px] overflow-hidden sm:h-[355px]">
                  <img key={heroSlides[heroSlide].src} src={heroSlides[heroSlide].src} alt={heroSlides[heroSlide].alt} className="hero-route-photo hero-slide-enter absolute inset-0 h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/80 via-[#102b3b]/20 to-transparent" />
                  <div className="absolute bottom-5 left-5 z-10 text-[#f8f4ea]"><div className="font-mono-custom text-[10px] uppercase tracking-[0.16em] text-[#9fe0db]">{heroSlides[heroSlide].label}</div><div className="mt-1 font-display text-lg font-bold">{heroSlides[heroSlide].detail}</div></div>
                  <div className="absolute bottom-5 right-5 z-10 flex gap-1.5">{heroSlides.map((slide, index) => <button key={slide.label} type="button" aria-label={`Show ${slide.label}`} onClick={() => setHeroSlide(index)} className={`h-2 rounded-full transition-all ${index === heroSlide ? 'w-7 bg-[#39b8b3]' : 'w-2 bg-[#f8f4ea]/70'}`} />)}</div>
                  <svg viewBox="0 0 620 400" className="hero-route-illustration h-full w-full" role="img" aria-label="Illustrated route from Portland to Boise">
                    <path className="map-water" d="M0 0h620v400H0z" /><path className="map-land" d="M0 56c48-19 72 5 106-3 33-8 40-32 81-19 39 12 53 3 87 22 37 21 48-9 83 0 38 9 54-16 90 8 28 19 47 4 81 20 37 17 57 5 92 23v293H0z" /><path className="map-land" d="M0 245c38-12 59 13 94-3 32-14 56 9 90-2 30-10 48 18 84 10 34-8 54 6 83 2 32-4 59 22 90 10 30-12 45 7 78-3 33-9 65 13 101 2v139H0z" /><path d="M72 0c30 69 18 104 54 144 34 38 10 93 43 130 31 34 36 82 50 126M400 0c-13 51-5 76 17 111 22 36-1 82 22 120 22 37 65 49 61 169" fill="none" stroke="#c1d9d9" strokeWidth="2" strokeDasharray="3 7" /><path className="map-route route-line" d="M136 108 C196 142 219 188 286 190 S362 214 397 261 S443 300 493 309" /><circle cx="136" cy="108" r="9" fill="#172a40" stroke="#f8f4ea" strokeWidth="4" /><circle cx="493" cy="309" r="9" fill="#087e9c" stroke="#f8f4ea" strokeWidth="4" /><circle cx="397" cy="261" r="7" fill="#f6b13a" stroke="#f8f4ea" strokeWidth="3" /><g transform="translate(214 155)"><rect width="112" height="35" rx="10" fill="#f8f4ea" /><text x="14" y="22" fill="#172a40" fontSize="12" fontWeight="700">On the move</text></g><g transform="translate(75 59)"><text fill="#526476" fontSize="12" fontWeight="700">PORTLAND</text></g><g transform="translate(452 336)"><text fill="#526476" fontSize="12" fontWeight="700">BOISE</text></g><g transform="translate(360 285)"><text fill="#799294" fontSize="10" fontWeight="600">I-84</text></g>
                  </svg>
                  <div className="absolute bottom-4 left-4 rounded-xl border border-[#d8e0df] bg-[#f8f4ea]/95 px-3 py-2 backdrop-blur-sm"><div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#526476]"><Truck className="h-3.5 w-3.5 text-[#087e9c]" /> Route 84 · westbound</div></div>
                </div>
                <div className="grid grid-cols-[1fr_auto] items-center gap-4 bg-[#172a40] px-5 py-5 text-[#f8f4ea] sm:px-7"><div><div className="font-mono-custom text-[10px] uppercase tracking-[0.15em] text-[#99b4ba]">Next arrival window</div><div className="mt-1 font-display text-xl font-bold tracking-[-0.03em]">Today · 16:00—16:30</div></div><div className="text-right"><div className="text-xs text-[#99b4ba]">Shipment</div><div className="font-mono-custom text-sm font-medium text-[#f6b13a]">CCH-284731</div></div></div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-[#d8e0df] bg-[#f0eee6]" aria-label="Company highlights">
          <div className="mx-auto grid max-w-[1240px] grid-cols-2 divide-x divide-[#d8e0df] sm:grid-cols-4 sm:px-8 lg:px-10">
            {[['24/7', 'operations desk', <Headphones key="headphones" />], ['47 states', 'covered daily', <Globe2 key="globe" />], ['98.6%', 'on-time arrival', <Clock3 key="clock" />], ['1 partner', 'from pickup to dropoff', <PackageCheck key="package" />]].map(([stat, label, icon], index) => <div key={label as string} className={`flex items-center gap-3 px-4 py-5 sm:justify-center sm:px-5 sm:py-7 ${index > 1 ? 'border-t border-[#d8e0df] sm:border-t-0' : ''}`} data-testid={`metric-${index}`}><span className="hidden h-9 w-9 items-center justify-center rounded-full bg-[#d4e8e6] text-[#087e9c] sm:flex">{icon}</span><div><div className="font-display text-xl font-bold tracking-[-0.04em] text-[#172a40] sm:text-2xl" data-testid={`text-metric-value-${index}`}>{stat}</div><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#718187] sm:text-xs">{label}</div></div></div>)}
          </div>
        </section>

        <section id="tracking" className="scroll-mt-8 px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
          <div className="mx-auto max-w-[1240px]">
            <div className="reveal mb-10 flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]">Shipment visibility</div><h2 className="font-display max-w-[560px] text-4xl font-bold leading-[1.03] tracking-[-0.055em] text-[#172a40] sm:text-5xl">Know where it is.<br /><span className="text-[#087e9c]">Know what happens next.</span></h2></div><p className="max-w-[320px] text-sm leading-6 text-[#526476]">One tracking number. Every handoff, scan, and arrival window in plain language.</p></div>
            <div className="reveal delay-1 grid overflow-hidden rounded-[24px] border border-[#cbdcdb] bg-[#e5f1ef] shadow-soft lg:grid-cols-[0.78fr_1.22fr]">
              <div className="bg-[#087e9c] p-6 text-[#f8f4ea] sm:p-9"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-[#bce5df]"><ScanLine className="h-4 w-4" /> Track in real time</div><h3 className="font-display mt-7 text-3xl font-bold leading-tight tracking-[-0.05em]">Your shipment has a story. We show you every chapter.</h3><p className="mt-5 text-sm leading-6 text-[#d7f0ec]">Enter the number from your confirmation email to see the latest movement and delivery plan.</p>
                 <form onSubmit={handleTrack} className="mt-8" data-testid="form-track-shipment"><label htmlFor="tracking-number" className="mb-2 block text-xs font-bold text-[#d7f0ec]">Tracking number</label><div className="flex items-center rounded-xl bg-[#f8f4ea] p-1.5 focus-within:ring-2 focus-within:ring-[#f6b13a]"><Search className="ml-3 h-4 w-4 text-[#718187]" /><input id="tracking-number" value={trackingCode} onChange={(event) => { setTrackingCode(event.target.value); setTrackingState('idle'); }} placeholder="CCH-284731" className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm font-semibold text-[#172a40] outline-none placeholder:text-[#99a9ad]" data-testid="input-tracking-number" /><button type="submit" className="rounded-lg bg-[#f6b13a] px-4 py-3 text-xs font-extrabold text-[#172a40] transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60" disabled={trackingState === 'loading'} data-testid="button-track-shipment">{trackingState === 'loading' ? 'Checking' : 'Track'}</button></div></form>
                 <div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" onClick={() => setScannerOpen(true)} className="flex items-center gap-2 rounded-lg border border-[#76c6c5] px-3 py-2.5 text-xs font-extrabold text-[#f8f4ea] transition-colors hover:bg-[#076f8a]" data-testid="button-open-barcode-scanner"><ScanLine className="h-4 w-4 text-[#f6b13a]" /> Scan barcode</button><span className="text-[11px] text-[#bce5df]">Use your camera or a handheld scanner.</span></div>
                <button type="button" onClick={tryDemo} className="mt-4 text-xs font-bold text-[#f6dd9e] underline decoration-[#f6b13a] underline-offset-4 hover:text-[#f8f4ea]" data-testid="button-demo-tracking">Try the demo tracking number</button>
                {trackingState === 'error' && <div className="mt-4 rounded-lg bg-[#075d74] px-3 py-2 text-xs font-semibold text-[#f8e1b4]" data-testid="status-tracking-error">We could not find that number. Check the code and try again.</div>}
              </div>
            <TrackingResult state={trackingState} code={submittedTrackingCode} shipment={shipmentQuery.data as AppShipment | undefined} onRetry={() => shipmentQuery.refetch()} />
            </div>
          </div>
        </section>

        <section id="services" className="scroll-mt-8 bg-[#172a40] px-5 py-20 text-[#f8f4ea] sm:px-8 lg:px-10 lg:py-28">
          <div className="mx-auto max-w-[1240px]"><div className="reveal grid gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:items-end"><div><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#f6b13a]">Built around your work</div><h2 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.055em] sm:text-5xl">Not just a truck.<br /><span className="text-[#7fd0d0]">A better handoff.</span></h2></div><p className="max-w-[520px] text-[15px] leading-7 text-[#b9cdd0] lg:justify-self-end">From one pallet to a recurring lane, our service flexes around the details that make your operation different.</p></div>
            <div className="reveal delay-1 mt-14 grid gap-px overflow-hidden rounded-[20px] border border-[#385263] bg-[#385263] sm:grid-cols-2 lg:grid-cols-4">{[[<Truck key="truck" />, 'Dedicated delivery', 'A vehicle and crew focused on getting your freight there safely, without the mystery miles.'], [<Box key="box" />, 'Cross-dock & storage', 'Short-term space, careful staging, and a clean next move when timing gets complicated.'], [<BarChart3 key="chart" />, 'Recurring routes', 'Reliable capacity for the lanes you run every week, with reporting that earns its place.'], [<Headphones key="support" />, 'Human support', 'One operations desk that knows your shipment and picks up when the plan changes.']].map(([icon, title, body], index) => <article key={title as string} className="group bg-[#1d3447] p-6 transition-colors hover:bg-[#244356] sm:p-7" data-testid={`card-service-${index}`}><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#315668] text-[#f6b13a] transition-transform group-hover:-translate-y-1">{icon}</div><h3 className="mt-9 font-display text-xl font-bold tracking-[-0.035em]">{title as string}</h3><p className="mt-3 text-sm leading-6 text-[#b9cdd0]">{body as string}</p><div className="mt-7 flex items-center gap-2 text-xs font-bold text-[#7fd0d0]">Learn more <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" /></div></article>)}</div>
          </div>
        </section>

        <section className="cargo-gallery border-b border-[#d8e0df] bg-[#eef6f5] px-5 py-20 sm:px-8 lg:px-10 lg:py-28" aria-labelledby="gallery-heading">
          <div className="mx-auto max-w-[1240px]">
            <div className="reveal flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]">Built to keep moving</div>
                <h2 id="gallery-heading" className="font-display max-w-[620px] text-4xl font-bold leading-[1.04] tracking-[-0.055em] text-[#172a40] sm:text-5xl">Good journeys start with <span className="text-[#087e9c]">great care.</span></h2>
              </div>
              <p className="max-w-[320px] text-sm leading-6 text-[#526476]">From the first pickup to the final handoff, every mile is handled with attention.</p>
            </div>
            <div className="reveal delay-1 mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <figure className="gallery-card gallery-card-wide group relative min-h-[340px] overflow-hidden rounded-[26px] bg-[#173746] shadow-lift">
                <img src="https://images.unsplash.com/photo-1601584115197-04ecc0da31d8?auto=format&fit=crop&w=1400&q=85" alt="Cargo truck driving on an open road" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/90 via-[#102b3b]/15 to-transparent" />
                <figcaption className="absolute bottom-0 left-0 p-7 text-[#f8f4ea]"><div className="font-mono-custom text-[10px] uppercase tracking-[0.16em] text-[#9fe0db]">01 · The open road</div><div className="mt-2 font-display text-2xl font-bold">Every mile accounted for.</div></figcaption>
              </figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1605733160314-4fc7dac4bb16?auto=format&fit=crop&w=900&q=85" alt="Worker loading parcels into a delivery vehicle" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Every handoff matters.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=900&q=85" alt="Airplane flying above the clouds" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Air freight, worldwide.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1586191582151-f73872dfd183?auto=format&fit=crop&w=900&q=85" alt="Cargo truck moving freight" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Built for the long haul.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1565610222536-ef125c59da2e?auto=format&fit=crop&w=900&q=85" alt="Stacked cargo containers at a shipping port" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Connected across oceans.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&w=900&q=85" alt="Warehouse worker organizing freight" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Organized at every stop.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1494412651409-8963ce7935a7?auto=format&fit=crop&w=900&q=85" alt="Container ship transporting cargo at sea" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Across every horizon.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1586528116493-da8b3f7a3f7d?auto=format&fit=crop&w=900&q=85" alt="Courier parcels prepared for dispatch" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Courier-ready consignments.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1601584115197-04ecc0da31d8?auto=format&fit=crop&w=900&q=85" alt="Fleet truck carrying commercial cargo" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Consignments in motion.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1580674684081-7617fbf3d745?auto=format&fit=crop&w=900&q=85" alt="Freight train carrying cargo containers" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Every route, connected.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1565610222536-ef125c59da2e?auto=format&fit=crop&w=900&q=85" alt="Cargo containers stacked at a busy terminal" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Ready for the next handoff.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1616401784845-180882ba9ba8?auto=format&fit=crop&w=900&q=85" alt="Courier holding a parcel at a doorstep" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">The final mile, made personal.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=900&q=85" alt="Cargo ship and cranes at a port" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Global cargo, carefully timed.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=900&q=85" alt="Warehouse worker scanning packed boxes" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Sorted, scanned, on schedule.</figcaption></figure>
              <figure className="gallery-card group relative min-h-[240px] overflow-hidden rounded-[26px] bg-[#173746] shadow-soft"><img src="/delivery-road.svg" alt="Heavy duty truck transporting freight" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#102b3b]/85 to-transparent" /><figcaption className="absolute bottom-0 left-0 p-5 text-sm font-bold text-[#f8f4ea]">Powering every delivery.</figcaption></figure>
            </div>
          </div>
        </section>

        <section id="process" className="scroll-mt-8 px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto max-w-[1240px]"><div className="reveal flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]">A steadier way forward</div><h2 className="font-display max-w-[610px] text-4xl font-bold leading-[1.04] tracking-[-0.055em] text-[#172a40] sm:text-5xl">Good logistics should feel <span className="text-[#087e9c]">unremarkable.</span></h2></div><p className="max-w-[305px] text-sm leading-6 text-[#526476]">The right shipment arrives. The right person knows why. That is the whole point.</p></div><div className="reveal delay-1 mt-14 grid gap-0 border-y border-[#d8e0df] md:grid-cols-3">{[['01', 'Tell us the real brief', 'A two-minute conversation about what is moving, when it matters, and what could go wrong.'], ['02', 'We make the plan visible', 'You get the right service, a clear price, and a live link your whole team can trust.'], ['03', 'We stay with the handoff', 'Our crew moves the freight. Our desk watches the details. You get on with your day.']].map(([number, title, body], index) => <article key={number} className={`relative py-8 md:px-8 md:py-10 ${index !== 0 ? 'border-t border-[#d8e0df] md:border-l md:border-t-0' : 'md:pl-0'}`} data-testid={`step-process-${index}`}><div className="font-mono-custom text-xs font-medium tracking-[0.17em] text-[#f0a72d]">{number}</div><h3 className="mt-7 font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">{title}</h3><p className="mt-3 max-w-[290px] text-sm leading-6 text-[#526476]">{body}</p>{index < 2 && <div className="absolute right-7 top-10 hidden text-[#c0d5d3] md:block"><ArrowRight className="h-5 w-5" /></div>}</article>)}</div></div></section>

        <section id="about" className="scroll-mt-8 border-y border-[#d8e0df] bg-[#e5f1ef] px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto grid max-w-[1240px] gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-20"><div className="reveal relative overflow-hidden rounded-[23px] bg-[#cadfdb] p-6 sm:p-9"><div className="absolute -right-12 -top-12 h-44 w-44 rounded-full border-[24px] border-[#b2d4d1]" /><div className="relative"><div className="flex items-center justify-between border-b border-[#a9cac5] pb-5"><span className="font-mono-custom text-[10px] font-medium uppercase tracking-[0.15em] text-[#526f72]">Operations note · 08:42</span><CircleHelp className="h-4 w-4 text-[#f0a72d]" /></div><blockquote className="mt-12 font-display text-3xl font-bold leading-[1.08] tracking-[-0.055em] text-[#172a40] sm:text-[2.65rem]">“The best update is the one you do not have to ask for.”</blockquote><div className="mt-12 flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f6b13a] font-display text-sm font-bold text-[#172a40]">MC</div><div><div className="text-sm font-extrabold text-[#172a40]">Maya Chen</div><div className="text-xs text-[#526f72]">Operations lead · Portland</div></div></div></div></div><div className="reveal delay-1"><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]">The Cargo Care difference</div><h2 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.055em] text-[#172a40] sm:text-5xl">Visibility is a service, not a feature.</h2><p className="mt-6 text-[15px] leading-7 text-[#526476]">A tracking link cannot fix a missed handoff. We pair useful technology with people who take ownership, so your customer experience stays steady when the road does not.</p><div className="mt-8 space-y-4">{['One accountable team from dock to doorstep', 'Arrival windows that reflect the real route', 'Updates written for people, not logistics software'].map((item, index) => <div key={item} className="flex items-center gap-3 text-sm font-bold text-[#172a40]" data-testid={`text-difference-${index}`}><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#087e9c] text-[#f8f4ea]"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>{item}</div>)}</div><a href="#quote" className="group mt-9 flex w-fit items-center gap-2 text-sm font-extrabold text-[#087e9c]" data-testid="link-about-quote">Work with a steadier partner <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></a></div></div></section>

        <section className="px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto max-w-[1240px]"><div className="reveal grid gap-7 lg:grid-cols-[0.78fr_1.22fr]"><div><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]">Questions, answered</div><h2 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.055em] text-[#172a40] sm:text-5xl">No fine print<br />fog.</h2><p className="mt-5 max-w-[300px] text-sm leading-6 text-[#526476]">Still curious? Our team would rather have the conversation than make you search for it.</p><a href="#contact" className="mt-7 flex w-fit items-center gap-2 text-sm font-extrabold text-[#087e9c]" data-testid="link-faq-contact">Ask our team <ArrowRight className="h-4 w-4" /></a></div><div className="border-t border-[#d8e0df]">{faqs.map(([question, answer], index) => <div key={question} className="border-b border-[#d8e0df]" data-testid={`faq-item-${index}`}><button type="button" onClick={() => setOpenFaq(openFaq === index ? null : index)} className="flex w-full items-center justify-between gap-5 py-5 text-left font-display text-lg font-bold tracking-[-0.03em] text-[#172a40]" data-testid={`button-faq-${index}`}><span>{question}</span><ChevronDown className={`h-5 w-5 shrink-0 text-[#087e9c] transition-transform ${openFaq === index ? 'rotate-180' : ''}`} /></button>{openFaq === index && <p className="max-w-[650px] pb-6 pr-8 text-sm leading-6 text-[#526476]" data-testid={`text-faq-answer-${index}`}>{answer}</p>}</div>)}</div></div></div></section>

        <section id="quote" className="scroll-mt-8 bg-[#f6b13a] px-5 py-20 sm:px-8 lg:px-10 lg:py-24"><div className="mx-auto grid max-w-[1240px] gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-center"><div className="reveal"><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#775017]">Let’s move something</div><h2 className="font-display text-4xl font-bold leading-[1.02] tracking-[-0.06em] text-[#172a40] sm:text-6xl">A better day<br />starts here.</h2><p className="mt-6 max-w-[380px] text-[15px] leading-7 text-[#49391e]">Tell us what is moving. We will tell you the clearest way to get it there.</p><div id="contact" className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm font-bold text-[#172a40]"><a href="mailto:hello@cargocarehub.com" className="flex items-center gap-2 hover:underline" data-testid="link-email-footer"><Mail className="h-4 w-4" /> hello@cargocarehub.com</a></div></div><QuoteForm submitted={quoteSubmitted} onSubmitted={() => setQuoteSubmitted(true)} onReset={() => setQuoteSubmitted(false)} /></div></section>
      </main>
      <footer className="bg-[#172a40] px-5 py-10 text-[#f8f4ea] sm:px-8 lg:px-10"><div className="mx-auto flex max-w-[1240px] flex-col justify-between gap-8 md:flex-row md:items-end"><div><a href="#top" data-testid="link-brand-footer"><AppMark light /></a><p className="mt-5 max-w-[280px] text-xs leading-5 text-[#9fb7ba]">Dependable movement for the moments that keep business moving.</p></div><div className="flex flex-wrap gap-x-6 gap-y-3 text-xs font-bold text-[#c0d4d5]"><a href="#tracking" className="transition-colors hover:text-[#f6b13a]" data-testid="link-track-footer">Track a shipment</a><a href="#services" className="transition-colors hover:text-[#f6b13a]" data-testid="link-services-footer">Services</a><a href="#quote" className="transition-colors hover:text-[#f6b13a]" data-testid="link-quote-footer">Contact</a><a href="/admin" className="transition-colors hover:text-[#f6b13a]" data-testid="link-admin-footer">Manage shipments</a></div><div className="flex items-center gap-2 text-right text-[10px] uppercase tracking-[0.13em] text-[#799699]"><MapPin className="h-3.5 w-3.5" /> Portland · Boise · Everywhere in between</div></div><div className="mx-auto mt-9 max-w-[1240px] border-t border-[#385263] pt-5 text-[10px] text-[#799699]">© 2024 Cargo Care. Clear routes. Careful hands.</div></footer>
      {scannerOpen && <BarcodeScanner onDetected={handleBarcodeDetected} onClose={() => setScannerOpen(false)} />}
    </div>
  );
}

function BarcodeScanner({ onDetected, onClose }: { onDetected: (value: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const onDetectedRef = useRef(onDetected);
  const [manualCode, setManualCode] = useState('');
  const [scannerState, setScannerState] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [scannerError, setScannerError] = useState('');
  const [manualError, setManualError] = useState('');

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    let cancelled = false;
    const reader = new BrowserMultiFormatReader();

    const startScanner = async () => {
      if (!videoRef.current) return;
      try {
        const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, (result) => {
          if (!result || cancelled) return;
          const value = result.getText().trim();
          if (!value) return;
          controls.stop();
          onDetectedRef.current(value);
        });
        if (cancelled) controls.stop();
        else {
          controlsRef.current = controls;
          setScannerState('scanning');
        }
      } catch {
        if (!cancelled) {
          setScannerState('error');
          setScannerError('Camera access was unavailable. You can still enter the tracking number below.');
        }
      }
    };

    void startScanner();
    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, []);

  const handleManualSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = manualCode.trim().toUpperCase();
    if (!normalized) {
      setManualError('Enter a tracking number to continue.');
      return;
    }
    onDetected(normalized);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#172a40]/65 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="barcode-scanner-heading" data-testid="dialog-barcode-scanner">
      <div className="w-full max-w-xl overflow-hidden rounded-t-[26px] border border-[#cbdcdb] bg-[#f8f4ea] shadow-lift sm:rounded-[26px]">
        <div className="flex items-start justify-between border-b border-[#d8e0df] px-5 py-5 sm:px-7">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-[#087e9c]"><ScanLine className="h-4 w-4" /> Shipment lookup</div>
            <h2 id="barcode-scanner-heading" className="font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">Scan your barcode</h2>
            <p className="mt-1 text-xs leading-5 text-[#718187]">Hold the shipment label inside the frame.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-[#526476] transition-colors hover:bg-[#e5f1ef]" aria-label="Close barcode scanner" data-testid="button-close-barcode-scanner"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-5 sm:p-7">
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-[#172a40]" data-testid="panel-barcode-camera">
            <video ref={videoRef} className="h-full w-full object-cover" autoPlay muted playsInline aria-label="Barcode camera preview" />
            {scannerState !== 'error' && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="barcode-scan-frame"><span /><span /><span /><span /></div></div>}
            <div className="absolute inset-x-0 bottom-0 bg-[#172a40]/75 px-4 py-3 text-center text-[11px] font-semibold text-[#f8f4ea]">
              {scannerState === 'starting' ? 'Starting camera…' : scannerState === 'scanning' ? 'Align the barcode inside the frame' : scannerError}
            </div>
          </div>
          <div className="my-5 flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.15em] text-[#718187]"><span className="h-px flex-1 bg-[#d8e0df]" /> Or enter it manually <span className="h-px flex-1 bg-[#d8e0df]" /></div>
          <form onSubmit={handleManualSubmit} className="flex gap-2" data-testid="form-manual-barcode">
            <input value={manualCode} onChange={(event) => { setManualCode(event.target.value); setManualError(''); }} autoFocus={false} placeholder="CCH-284731" className="min-w-0 flex-1 rounded-xl border border-[#cbdcdb] bg-[#f0eee6] px-3.5 py-3 text-sm font-semibold text-[#172a40] outline-none focus:ring-2 focus:ring-[#087e9c]" aria-label="Enter tracking number manually" data-testid="input-manual-barcode" />
            <button type="submit" className="flex items-center gap-2 rounded-xl bg-[#087e9c] px-4 py-3 text-xs font-extrabold text-[#f8f4ea] transition-colors hover:bg-[#076f8a]" data-testid="button-submit-manual-barcode">Track <ArrowRight className="h-4 w-4" /></button>
          </form>
          {manualError && <div className="mt-3 text-xs font-bold text-[#a64f32]" data-testid="status-manual-barcode-error">{manualError}</div>}
        </div>
      </div>
    </div>
  );
}

function TrackingResult({ state, code, shipment, onRetry }: { state: TrackingState; code: string; shipment?: AppShipment; onRetry: () => void }) {
  if (state === 'idle') {
    return <div className="flex min-h-[330px] flex-col items-center justify-center p-6 text-center sm:p-9"><div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#cfe7e4] text-[#087e9c]"><RouteIcon className="h-7 w-7" /></div><h3 className="mt-5 font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">A clear view, on demand.</h3><p className="mt-2 max-w-[300px] text-sm leading-6 text-[#718187]">Your delivery timeline will appear here. No jargon, no chasing down updates.</p></div>;
  }
  if (state === 'error') {
    return <div className="flex min-h-[330px] flex-col items-center justify-center p-6 text-center sm:p-9" data-testid="panel-tracking-empty"><div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f5dfd5] text-[#a64f32]"><Search className="h-7 w-7" /></div><h3 className="mt-5 font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">No route found yet.</h3><p className="mt-2 max-w-[320px] text-sm leading-6 text-[#718187]">Double-check the tracking number. If the shipment was just created, it may take a moment for the public link to become available.</p><button type="button" onClick={onRetry} className="mt-5 text-sm font-extrabold text-[#087e9c] underline underline-offset-4" data-testid="button-retry-tracking">Try this number again</button></div>;
  }
  if (state === 'loading' || !shipment) {
    return <div className="min-h-[330px] p-6 sm:p-9" data-testid="panel-tracking-loading"><div className="flex items-start justify-between border-b border-[#cbdcdb] pb-6"><div><div className="skeleton-line h-3 w-28 rounded" /><div className="skeleton-line mt-4 h-7 w-52 rounded" /></div><div className="skeleton-line h-7 w-20 rounded-full" /></div><div className="mt-7 space-y-5">{[1, 2, 3, 4].map((item) => <div key={item} className="flex gap-4"><div className="skeleton-line h-4 w-4 rounded-full" /><div className="skeleton-line h-4 w-3/4 rounded" /></div>)}</div></div>;
  }
  const progress = shipment.status === 'delivered' ? 100 : shipment.status === 'out_for_delivery' ? 82 : shipment.status === 'in_transit' ? 58 : shipment.status === 'collected' ? 28 : 8;
  return <div className="p-6 sm:p-9" data-testid="panel-tracking-result"><div className="mb-5 flex justify-end"><button type="button" onClick={() => downloadTrackingReceipt(shipment, code)} className="flex items-center gap-2 rounded-xl border border-[#b8cfce] bg-[#f8f4ea] px-4 py-2.5 text-xs font-extrabold text-[#087e9c] transition-colors hover:bg-[#d9eeec]" data-testid="button-download-tracking-receipt"><Download className="h-4 w-4" /> Download receipt</button></div><div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#cbdcdb] pb-6"><div><div className="font-mono-custom text-xs font-medium tracking-[0.12em] text-[#087e9c]" data-testid="text-tracking-code">{code}</div><h3 className="mt-2 font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]" data-testid="text-tracking-status">{statusLabels[shipment.status]}</h3></div><span className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${statusTone(shipment.status)}`} data-testid="status-tracking-found">{shipment.status === 'delivered' ? 'Delivered' : 'Live · refreshes every 15 sec'}</span></div><div className="mt-6 grid gap-3 rounded-2xl border border-[#cbdcdb] bg-[#f8f4ea] p-4 sm:grid-cols-3" data-testid="panel-shipment-summary"><div><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#718187]">From</div><div className="mt-1 text-sm font-bold text-[#172a40]" data-testid="text-tracking-origin">{shipment.origin}</div></div><div><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#718187]">To</div><div className="mt-1 text-sm font-bold text-[#172a40]" data-testid="text-tracking-destination">{shipment.destination}</div></div><div><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#718187]">Last seen</div><div className="mt-1 text-sm font-bold text-[#172a40]" data-testid="text-tracking-location">{shipment.currentLocation}</div></div></div><LocationMap location={shipment.currentLocation} className="mt-5"/><div className="mt-5 rounded-2xl bg-[#172a40] p-5 text-[#f8f4ea]"><div className="flex justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#b9cdd0]"><span>{shipment.origin}</span><span>{shipment.destination}</span></div><div className="relative mt-5 h-2 rounded-full bg-[#385263]"><div className="h-full rounded-full bg-[#7fd0d0] transition-[width] duration-1000" style={{ width: `${progress}%` }} /><span className="absolute top-1/2 -translate-y-1/2 transition-[left] duration-1000" style={{ left: `calc(${progress}% - 12px)` }}><Truck className="h-6 w-6 text-[#f6b13a] drop-shadow" /></span></div><div className="mt-4 text-xs text-[#d5e6e2]">Current scan: <strong className="text-white">{shipment.currentLocation}</strong><span className="ml-2 text-[#99b4ba]">· position based on latest operator scan</span></div></div><div className="mt-7 space-y-0" data-testid="list-tracking-events">{shipment.events.length ? shipment.events.map((event, index) => <div key={event.id} className="relative flex gap-4 pb-6 last:pb-0" data-testid={`row-tracking-event-${event.id}`}>{index < shipment.events.length - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-[#b7d1cf]" />}<span className="relative z-10 mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-[#087e9c] bg-[#087e9c] text-[#f8f4ea]"><Check className="h-2.5 w-2.5" strokeWidth={4} /></span><div className="flex flex-1 items-start justify-between gap-3"><div><div className="text-sm font-bold text-[#172a40]">{statusLabels[event.status]}</div><div className="mt-1 text-xs text-[#718187]">{event.location}{event.note ? ` · ${event.note}` : ''}</div></div><div className="text-right font-mono-custom text-[10px] text-[#718187]">{formatDate(event.occurredAt, true)}</div></div></div>) : <div className="rounded-xl border border-dashed border-[#a9cac5] p-5 text-sm text-[#718187]" data-testid="empty-tracking-events">Your first movement will appear here soon.</div>}</div>{shipment.media?.length > 0 && <section className="mt-7 border-t border-[#cbdcdb] pt-6"><h4 className="font-display text-lg font-bold text-[#172a40]">Shipment photos & videos</h4><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{shipment.media.map((item, index) => <div key={`${item.name}-${index}`} className="overflow-hidden rounded-xl bg-[#172a40]">{item.type.startsWith('video/') ? <video src={item.dataUrl} controls playsInline className="aspect-video w-full object-cover" aria-label={item.name} /> : <a href={item.dataUrl} target="_blank" rel="noreferrer"><img src={item.dataUrl} alt={item.name} className="aspect-video w-full object-cover transition-transform hover:scale-[1.03]" /></a>}<div className="truncate px-3 py-2 text-[10px] text-white">{item.name}</div></div>)}</div></section>}<div className="mt-7 flex items-center gap-2 border-t border-[#cbdcdb] pt-5 text-xs font-semibold text-[#526476]"><LockKeyhole className="h-4 w-4 text-[#087e9c]" /> Shipment details and media are shared through your tracking link.</div></div>;
}

function QuoteForm({ submitted, onSubmitted, onReset }: { submitted: boolean; onSubmitted: () => void; onReset: () => void }) {
  if (submitted) return <div className="reveal delay-1 flex min-h-[300px] flex-col items-center justify-center rounded-[22px] bg-[#f8f4ea] p-6 text-center shadow-lift sm:p-8" data-testid="panel-quote-success"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#cde8e4] text-[#087e9c]"><Check className="h-7 w-7" strokeWidth={3} /></div><h3 className="mt-5 font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">We have your note.</h3><p className="mt-2 max-w-[310px] text-sm leading-6 text-[#526476]">A Cargo Care specialist will reach out shortly to learn the details and shape a clear next step.</p><button type="button" onClick={onReset} className="mt-6 text-sm font-extrabold text-[#087e9c] underline underline-offset-4" data-testid="button-new-quote">Send another request</button></div>;
  return <form onSubmit={(event) => { event.preventDefault(); onSubmitted(); }} className="reveal delay-1 rounded-[22px] bg-[#f8f4ea] p-6 shadow-lift sm:p-8" data-testid="form-quote"><div className="mb-7 flex items-center justify-between border-b border-[#d8e0df] pb-5"><div><h3 className="font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">Start a conversation</h3><p className="mt-1 text-xs text-[#718187]">No pressure. Just a clear next step.</p></div><Box className="h-6 w-6 text-[#087e9c]" /></div><div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-bold text-[#526476]">Your name<input required name="name" className="mt-2 w-full rounded-xl border border-[#cbdcdb] bg-[#f0eee6] px-3.5 py-3 text-sm text-[#172a40] outline-none focus:ring-2 focus:ring-[#087e9c]" placeholder="Avery Morgan" data-testid="input-quote-name" /></label><label className="text-xs font-bold text-[#526476]">Work email<input required type="email" name="email" className="mt-2 w-full rounded-xl border border-[#cbdcdb] bg-[#f0eee6] px-3.5 py-3 text-sm text-[#172a40] outline-none focus:ring-2 focus:ring-[#087e9c]" placeholder="avery@company.com" data-testid="input-quote-email" /></label></div><label className="mt-4 block text-xs font-bold text-[#526476]">What are you moving?<textarea required name="details" rows={3} className="mt-2 w-full resize-none rounded-xl border border-[#cbdcdb] bg-[#f0eee6] px-3.5 py-3 text-sm text-[#172a40] outline-none focus:ring-2 focus:ring-[#087e9c]" placeholder="A recurring lane, a time-sensitive pallet, a question…" data-testid="input-quote-details" /></label><button type="submit" className="group mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#087e9c] px-5 py-3.5 text-sm font-extrabold text-[#f8f4ea] transition-colors hover:bg-[#076f8a]" data-testid="button-submit-quote">Send to our team <Send className="h-4 w-4 transition-transform group-hover:translate-x-1" /></button><div className="mt-4 flex items-center justify-center gap-2 text-[10px] font-semibold text-[#718187]"><ShieldCheck className="h-3.5 w-3.5 text-[#087e9c]" /> Your details stay with our team.</div></form>;
}

function AdminLoading() {
  return <div className="admin-shell min-h-[100dvh]"><div className="border-b border-[#d8e0df] bg-[#f8f4ea]"><div className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-4 sm:px-8"><div className="skeleton-line h-10 w-36 rounded-xl" /><div className="skeleton-line h-8 w-24 rounded-full" /></div></div><main className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 lg:py-16"><div className="skeleton-line h-4 w-32 rounded" /><div className="skeleton-line mt-5 h-14 w-3/4 max-w-xl rounded" /><div className="mt-12 grid gap-8 lg:grid-cols-2"><div className="skeleton-line h-[560px] rounded-[24px]" /><div className="skeleton-line h-[560px] rounded-[24px]" /></div></main></div>;
}

function AdminLogin({ invalidApiResponse = false }: { invalidApiResponse?: boolean }) {
  const queryClient = useQueryClient();
  const loginAdmin = useLoginAdmin();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSuccess(false);
    loginAdmin.mutate({ data: { username: username.trim(), password } }, {
      onSuccess: (session) => {
        queryClient.setQueryData(getGetCurrentAdminQueryKey(), session);
        setSuccess(true);
      },
    });
  };

  return <div className="admin-shell min-h-[100dvh] text-[#172a40]"><header className="border-b border-[#d8e0df] bg-[#f8f4ea]/90 backdrop-blur-md"><nav className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-4 sm:px-8 lg:px-10"><a href="/" data-testid="link-admin-login-brand"><AppMark /></a><a href="/" className="flex items-center gap-2 text-xs font-extrabold text-[#087e9c]" data-testid="link-login-public"><ArrowRight className="h-4 w-4 rotate-180" /> Back to public site</a></nav></header><main className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 py-12 sm:px-8 lg:min-h-[calc(100dvh-73px)] lg:grid-cols-[1fr_0.82fr] lg:gap-24 lg:px-10 lg:py-20"><div className="admin-sidebar-grid relative overflow-hidden rounded-[28px] bg-[#172a40] p-7 text-[#f8f4ea] sm:p-12"><div className="absolute -right-16 -top-16 h-48 w-48 rounded-full border-[28px] border-[#315668]" /><div className="relative"><div className="mb-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f6b13a] text-[#172a40]"><LayoutDashboard className="h-6 w-6" /></div><div className="text-xs font-bold uppercase tracking-[0.17em] text-[#7fd0d0]">Private operations desk</div><h1 className="mt-5 max-w-[510px] font-display text-4xl font-bold leading-[0.98] tracking-[-0.06em] sm:text-6xl">Keep every handoff <span className="text-[#7fd0d0]">visible.</span></h1><p className="mt-7 max-w-[410px] text-[15px] leading-7 text-[#b9cdd0]">Sign in to create shipment records, share tracking details, and keep your customers close to the next move.</p><div className="mt-12 grid gap-4 text-sm font-bold text-[#d5e6e2] sm:grid-cols-2"><div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#244356] text-[#f6b13a]"><Check className="h-4 w-4" /></span>Live shipment records</div><div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#244356] text-[#f6b13a]"><Check className="h-4 w-4" /></span>Clear customer updates</div></div></div></div><section className="mx-auto w-full max-w-[460px]" aria-labelledby="login-heading"><div className="mb-8"><div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]"><LockKeyhole className="h-4 w-4" /> Secure sign in</div><h2 id="login-heading" className="font-display text-4xl font-bold leading-[1.02] tracking-[-0.055em]">Welcome back to the desk.</h2><p className="mt-4 text-sm leading-6 text-[#718187]">Use your Cargo Care operations credentials to continue.</p></div><form onSubmit={handleLogin} className="rounded-[24px] border border-[#cbdcdb] bg-[#f8f4ea] p-6 shadow-soft sm:p-8" data-testid="form-admin-login"><label className="block text-xs font-bold text-[#526476]">Username<input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="admin-input" placeholder="operations@cargocare" data-testid="input-admin-username" /></label><label className="mt-5 block text-xs font-bold text-[#526476]">Password<div className="relative"><input required type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="admin-input pr-20" placeholder="Enter your password" data-testid="input-admin-password" /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[#087e9c]" data-testid="button-toggle-password">{showPassword ? 'Hide' : 'Show'}</button></div></label>{invalidApiResponse && <div className="mt-5 rounded-xl bg-[#f8dfd6] px-4 py-3 text-sm font-bold leading-6 text-[#8a321c]" data-testid="status-api-config-error">The admin API is not connected. Edit <strong>config.js</strong> and set <strong>apiBaseUrl</strong> to the public Replit API URL.</div>}{loginAdmin.isError && <div className="mt-5 rounded-xl bg-[#f8dfd6] px-4 py-3 text-sm font-bold text-[#8a321c]" data-testid="status-login-error">{loginAdmin.error?.message || "We could not sign you in. Check your username and password, then try again."}</div>}{success && <div className="mt-5 rounded-xl bg-[#d9eeec] px-4 py-3 text-sm font-bold text-[#075d74]" data-testid="status-login-success">Signed in. Loading your shipment desk.</div>}<button type="submit" disabled={loginAdmin.isPending} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#087e9c] px-5 py-4 text-sm font-extrabold text-[#f8f4ea] transition-all hover:bg-[#076f8a] disabled:cursor-wait disabled:opacity-60" data-testid="button-admin-login">{loginAdmin.isPending ? 'Checking credentials' : 'Sign in to operations'} <ArrowRight className="h-4 w-4" /></button><div className="mt-5 flex items-center justify-center gap-2 text-[10px] font-semibold text-[#718187]"><ShieldCheck className="h-3.5 w-3.5 text-[#087e9c]" /> Your session is protected.</div></form></section></main></div>;
}

async function filesToMedia(files: FileList | null): Promise<ShipmentMedia[]> {
  const selected = Array.from(files ?? []);
  if (selected.some((file) => !file.type.startsWith('image/') && !file.type.startsWith('video/'))) throw new Error('Choose image or video files.');
  if (selected.some((file) => file.size > 4 * 1024 * 1024)) throw new Error('Each photo or video must be 4 MB or smaller.');
  return Promise.all(selected.map((file) => new Promise<ShipmentMedia>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, type: file.type, dataUrl: String(reader.result) });
    reader.onerror = () => reject(new Error('A file could not be read.'));
    reader.readAsDataURL(file);
  })));
}

function LocationMap({ location, className = '' }: { location: string; className?: string }) {
  const query = useDeferredValue(location.trim());
  if (!query) return null;
  const mapUrl = googleMapsApiKey
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(googleMapsApiKey)}&q=${encodeURIComponent(query)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  return <section className={`${className} overflow-hidden rounded-2xl border border-[#cbdcdb] bg-[#f8f4ea]`} aria-label={`Map for ${query}`} data-testid="panel-location-map">
    {googleMapsApiKey ? <iframe src={mapUrl} title={`Map showing ${query}`} className="h-64 w-full border-0 sm:h-72" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /> : <a href={mapUrl} target="_blank" rel="noreferrer" className="flex min-h-24 items-center justify-between gap-4 px-4 py-3 text-sm font-bold text-[#087e9c]">
      <span><span className="block text-[10px] uppercase tracking-wider text-[#718187]">Current address</span><span className="mt-1 block">{query}</span><span className="mt-1 block text-xs font-medium text-[#718187]">Open this address in Google Maps</span></span><MapPin className="h-5 w-5 shrink-0" />
    </a>}
  </section>;
}

function ShipmentFields({ values, update, includeTracking }: { values: ShipmentFormValues; update: (field: Exclude<keyof ShipmentFormValues, 'media'>, value: string) => void; includeTracking: boolean }) {
  return <div className="space-y-4">{includeTracking && <label className="block text-xs font-bold text-[#526476]">Tracking number<input readOnly value={values.trackingNumber} className="admin-input cursor-not-allowed bg-[#e5f1ef] font-mono-custom" data-testid="input-admin-tracking-number" /><span className="mt-1 block text-[10px] font-semibold text-[#718187]">Generated automatically for this shipment.</span></label>}<div className="grid gap-4 sm:grid-cols-2"><label className="block text-xs font-bold text-[#526476]">Recipient name<input required value={values.recipientName} onChange={(event) => update('recipientName', event.target.value)} placeholder="Avery Morgan" className="admin-input" data-testid={`${includeTracking ? 'input-admin-recipient' : 'input-edit-recipient'}`} /></label><label className="block text-xs font-bold text-[#526476]">Service type<input required value={values.serviceType} onChange={(event) => update('serviceType', event.target.value)} placeholder="Dedicated delivery" className="admin-input" data-testid={`${includeTracking ? 'input-admin-service' : 'input-edit-service'}`} /></label></div><div className="grid gap-4 sm:grid-cols-2"><label className="block text-xs font-bold text-[#526476]">Origin<input required value={values.origin} onChange={(event) => update('origin', event.target.value)} placeholder="Portland, OR" className="admin-input" data-testid={`${includeTracking ? 'input-admin-origin' : 'input-edit-origin'}`} /></label><label className="block text-xs font-bold text-[#526476]">Destination<input required value={values.destination} onChange={(event) => update('destination', event.target.value)} placeholder="Boise, ID" className="admin-input" data-testid={`${includeTracking ? 'input-admin-destination' : 'input-edit-destination'}`} /></label></div><div className="grid gap-4 sm:grid-cols-2"><label className="block text-xs font-bold text-[#526476]">Current location<input required value={values.currentLocation} onChange={(event) => update('currentLocation', event.target.value)} placeholder="Ontario, OR" className="admin-input" data-testid={`${includeTracking ? 'input-admin-location' : 'input-edit-location'}`} /><span className="mt-1 block text-[10px] font-semibold text-[#718187]">Enter the latest address or scan location.</span></label><label className="block text-xs font-bold text-[#526476]">Status<select value={values.status} onChange={(event) => update('status', event.target.value)} className="admin-input" data-testid={`${includeTracking ? 'select-admin-status' : 'select-edit-status'}`}>{shipmentStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label></div><LocationMap location={values.currentLocation} /><label className="block text-xs font-bold text-[#526476]">Estimated delivery<input type="datetime-local" value={values.estimatedDelivery} onChange={(event) => update('estimatedDelivery', event.target.value)} className="admin-input" data-testid={`${includeTracking ? 'input-admin-estimated-delivery' : 'input-edit-estimated-delivery'}`} /></label><label className="block text-xs font-bold text-[#526476]">Internal note<textarea value={values.notes} onChange={(event) => update('notes', event.target.value)} rows={3} placeholder="Gate code, handling note, or customer context" className="admin-input resize-none" data-testid={`${includeTracking ? 'textarea-admin-notes' : 'textarea-edit-notes'}`} /></label></div>;
}

function ShipmentMediaSection({ media, onChange, testId }: { media: ShipmentMedia[]; onChange: (media: ShipmentMedia[]) => void; testId: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [mediaError, setMediaError] = useState('');

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setMediaError('');
    setIsReading(true);
    try {
      const incoming = await filesToMedia(files);
      const combined = [...media, ...incoming];
      if (combined.length > 8) throw new Error('You can add up to 8 files per shipment.');
      if (combined.reduce((total, file) => total + file.dataUrl.length, 0) > 10 * 1024 * 1024) throw new Error('Keep the total upload size under 10 MB.');
      onChange(combined);
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : 'Unable to read those files.');
    } finally {
      setIsReading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return <section className="rounded-2xl border border-[#cbdcdb] bg-white p-5 shadow-sm sm:p-6" aria-labelledby={`${testId}-heading`} data-testid={testId}>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e5f1ef] text-[#087e9c]"><ImageIcon className="h-5 w-5" /></span>
        <div><h3 id={`${testId}-heading`} className="font-display text-lg font-bold tracking-[-0.03em] text-[#172a40]">Consignment media</h3><p className="mt-1 max-w-lg text-xs leading-5 text-[#718187]">Document item condition, packaging, and handoff with clear photos or short videos.</p></div>
      </div>
      <span className="rounded-full border border-[#d8e0df] bg-[#f8f4ea] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#526476]">{media.length} / 8 files</span>
    </div>

    <input ref={inputRef} type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(event) => { void handleFiles(event.target.files); }} data-testid={`${testId}-input`} />
    <div
      role="button"
      tabIndex={0}
      aria-label="Choose or drop shipment photos and videos"
      onClick={() => inputRef.current?.click()}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); inputRef.current?.click(); } }}
      onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(event) => { event.preventDefault(); setIsDragging(false); void handleFiles(event.dataTransfer.files); }}
      className={`mt-5 flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-6 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-[#087e9c] ${isDragging ? 'border-[#087e9c] bg-[#d9eeec]' : 'border-[#a9cac5] bg-[#f7faf9] hover:border-[#087e9c] hover:bg-[#eef6f4]'}`}
      data-testid={`${testId}-dropzone`}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#087e9c] shadow-sm"><UploadCloud className="h-5 w-5" /></span>
      <p className="mt-3 text-sm font-extrabold text-[#172a40]">{isReading ? 'Preparing your files…' : 'Drop photos or videos here'}</p>
      <p className="mt-1 text-xs text-[#718187]">or <span className="font-extrabold text-[#087e9c]">browse files</span> from your device</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2"><span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[#526476]"><ImageIcon className="h-3 w-3 text-[#087e9c]" /> Photos</span><span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[#526476]"><VideoIcon className="h-3 w-3 text-[#087e9c]" /> Videos</span></div>
    </div>
    <p className="mt-3 text-[10px] leading-5 text-[#718187]">Up to 8 files · 4 MB maximum per file · 10 MB total. Files are attached to the tracking record when you save.</p>
    {mediaError && <p className="mt-3 rounded-lg bg-[#f8dfd6] px-3 py-2 text-xs font-bold text-[#8a321c]" role="alert">{mediaError}</p>}

    {media.length > 0 && <div className="mt-6 border-t border-[#e2e9e7] pt-5">
      <div className="mb-3 flex items-center justify-between"><h4 className="text-xs font-extrabold text-[#172a40]">Ready to save</h4><span className="text-[10px] font-semibold text-[#718187]">{media.length} {media.length === 1 ? 'file' : 'files'}</span></div>
      <div className="grid gap-3 sm:grid-cols-2">
        {media.map((item, index) => <article key={`${item.name}-${index}`} className="group flex min-w-0 items-center gap-3 rounded-xl border border-[#d8e0df] bg-[#fbfcfb] p-2.5 transition-shadow hover:shadow-soft" data-testid={`${testId}-file-${index}`}>
          <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-[#172a40]">
            {item.type.startsWith('video/') ? <><video src={item.dataUrl} className="h-full w-full object-cover" preload="metadata" muted /><span className="absolute inset-0 flex items-center justify-center bg-[#172a40]/20"><Play className="h-5 w-5 fill-white text-white drop-shadow" /></span></> : <img src={item.dataUrl} alt="" className="h-full w-full object-cover" />}
          </div>
          <div className="min-w-0 flex-1"><div className="truncate text-xs font-extrabold text-[#172a40]" title={item.name}>{item.name}</div><div className="mt-1 flex items-center gap-1.5 text-[10px] font-semibold text-[#718187]">{item.type.startsWith('video/') ? <VideoIcon className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}{item.type.startsWith('video/') ? 'Video' : 'Photo'} <span>·</span> Ready</div></div>
          <button type="button" onClick={() => onChange(media.filter((_, itemIndex) => itemIndex !== index))} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#718187] transition-colors hover:bg-[#f8dfd6] hover:text-[#a64f32] focus:outline-none focus:ring-2 focus:ring-[#a64f32]" aria-label={`Remove ${item.name}`} data-testid={`${testId}-remove-${index}`}><X className="h-4 w-4" /></button>
        </article>)}
      </div>
    </div>}
  </section>;
}

function toFormValues(shipment: AppShipment): ShipmentFormValues {
  return { trackingNumber: shipment.trackingNumber, origin: shipment.origin, destination: shipment.destination, recipientName: shipment.recipientName, serviceType: shipment.serviceType, status: shipment.status, currentLocation: shipment.currentLocation, estimatedDelivery: shipment.estimatedDelivery ? new Date(shipment.estimatedDelivery).toISOString().slice(0, 16) : '', notes: shipment.notes ?? '', media: shipment.media ?? [] };
}

function AdminDashboard({ session }: { session: AuthSession }) {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const shipmentsQuery = useListShipments({ query: { refetchOnMount: 'always', queryKey: getListShipmentsQueryKey() } });
  const createShipment = useCreateShipment();
  const updateShipment = useUpdateShipment();
  const logoutAdmin = useLogoutAdmin();
  const [createForm, setCreateForm] = useState<ShipmentFormValues>(createShipmentForm);
  const [editForm, setEditForm] = useState<ShipmentFormValues | null>(null);
  const [selectedShipment, setSelectedShipment] = useState<Shipment | null>(null);
  const [editEventNote, setEditEventNote] = useState('');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');

  const shipments = shipmentsQuery.data ?? [];
  const filteredShipments = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return shipments;
    return shipments.filter((shipment) => [shipment.trackingNumber, shipment.recipientName, shipment.origin, shipment.destination, shipment.currentLocation].some((value) => value.toLowerCase().includes(needle)));
  }, [search, shipments]);

  const updateCreate = (field: Exclude<keyof ShipmentFormValues, 'media'>, value: string) => {
    setNotice('');
    setCreateForm((current) => ({ ...current, [field]: value }));
  };

  const updateEdit = (field: Exclude<keyof ShipmentFormValues, 'media'>, value: string) => {
    setNotice('');
    setEditForm((current) => current ? { ...current, [field]: value } : current);
  };

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
  const payload: AppShipmentInput = { trackingNumber: createForm.trackingNumber.trim().toUpperCase(), origin: createForm.origin.trim(), destination: createForm.destination.trim(), recipientName: createForm.recipientName.trim(), serviceType: createForm.serviceType.trim(), status: createForm.status, currentLocation: createForm.currentLocation.trim(), estimatedDelivery: createForm.estimatedDelivery ? new Date(createForm.estimatedDelivery).toISOString() : null, notes: createForm.notes.trim() || null, media: createForm.media };
    createShipment.mutate({ data: payload }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListShipmentsQueryKey() });
        setCreateForm(createShipmentForm());
        setNotice(`Shipment created. Tracking number: ${payload.trackingNumber}`);
      },
    });
  };

  const openEdit = (shipment: Shipment) => {
    setSelectedShipment(shipment);
    setEditForm(toFormValues(shipment as AppShipment));
    setEditEventNote('');
    setNotice('');
  };

  const handleUpdate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedShipment || !editForm) return;
    const payload: AppUpdateShipmentInput = { origin: editForm.origin.trim(), destination: editForm.destination.trim(), recipientName: editForm.recipientName.trim(), serviceType: editForm.serviceType.trim(), status: editForm.status, currentLocation: editForm.currentLocation.trim(), estimatedDelivery: editForm.estimatedDelivery ? new Date(editForm.estimatedDelivery).toISOString() : null, notes: editForm.notes.trim() || null, eventNote: editEventNote.trim() || null, media: editForm.media };
    updateShipment.mutate({ trackingNumber: selectedShipment.trackingNumber, data: payload }, {
      onSuccess: (updated) => {
        queryClient.setQueryData(getGetShipmentQueryKey(updated.trackingNumber), updated);
        queryClient.invalidateQueries({ queryKey: getListShipmentsQueryKey() });
        setSelectedShipment(updated);
        setEditForm(toFormValues(updated as AppShipment));
        setNotice(`${updated.trackingNumber} updated. A new tracking event was added.`);
      },
    });
  };

  const handleLogout = () => {
    logoutAdmin.mutate(undefined, {
      onSuccess: () => {
        queryClient.removeQueries({ queryKey: getGetCurrentAdminQueryKey() });
        setLocation('/admin');
      },
    });
  };

  const lastUpdated = shipments.length ? shipments.reduce((latest, shipment) => new Date(shipment.updatedAt) > new Date(latest) ? shipment.updatedAt : latest, shipments[0].updatedAt) : null;

  return <div className="admin-shell min-h-[100dvh] text-[#172a40]"><header className="border-b border-[#d8e0df] bg-[#f8f4ea]/95 backdrop-blur-md"><nav className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 sm:px-8 lg:px-10"><a href="/" data-testid="link-admin-brand"><AppMark /></a><div className="flex items-center gap-3 sm:gap-5"><div className="hidden text-right sm:block"><div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#718187]">Signed in as</div><div className="text-sm font-extrabold text-[#172a40]" data-testid="text-admin-username">{session.user.username}</div></div><span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d9eeec] text-[#087e9c]" data-testid="avatar-admin"><UserRound className="h-4 w-4" /></span><button type="button" onClick={handleLogout} disabled={logoutAdmin.isPending} className="flex items-center gap-2 rounded-full border border-[#b8cfce] px-3 py-2 text-xs font-extrabold text-[#087e9c] transition-colors hover:bg-[#d9eeec] disabled:opacity-60" data-testid="button-admin-logout"><LogOut className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{logoutAdmin.isPending ? 'Signing out' : 'Sign out'}</span></button></div></nav></header><main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10 lg:py-12"><div className="mb-9 flex flex-col justify-between gap-5 lg:flex-row lg:items-end"><div><div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]"><span className="h-2 w-2 rounded-full bg-[#f6b13a]" /> Shipment control</div><h1 className="font-display text-4xl font-bold leading-[1.02] tracking-[-0.06em] sm:text-6xl">The desk, <span className="text-[#087e9c]">in order.</span></h1><p className="mt-4 max-w-xl text-[15px] leading-7 text-[#526476]">Create a record when freight is booked. Keep the next handoff clear as the route changes.</p></div><div className="flex items-center gap-3 rounded-2xl border border-[#cbdcdb] bg-[#f8f4ea] px-4 py-3 shadow-soft" data-testid="status-admin-sync"><span className="relative flex h-2.5 w-2.5"><span className="status-pulse absolute inset-0 rounded-full bg-[#48a77a]" /><span className="relative h-2.5 w-2.5 rounded-full bg-[#48a77a]" /></span><div><div className="text-xs font-extrabold text-[#2c6a47]">Desk connected</div><div className="text-[10px] text-[#718187]" data-testid="text-admin-last-updated">{lastUpdated ? `Last record change ${formatDate(lastUpdated, true)}` : 'Ready for your first record'}</div></div></div></div><div className="mb-8 grid gap-3 sm:grid-cols-3"><div className="rounded-2xl border border-[#cbdcdb] bg-[#f8f4ea] p-4" data-testid="metric-admin-total"><div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#718187]">Total records</div><div className="mt-2 font-display text-3xl font-bold tracking-[-0.05em]">{shipments.length}</div></div><div className="rounded-2xl border border-[#cbdcdb] bg-[#f8f4ea] p-4" data-testid="metric-admin-active"><div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#718187]">In motion</div><div className="mt-2 font-display text-3xl font-bold tracking-[-0.05em]">{shipments.filter((shipment) => !['created', 'delivered'].includes(shipment.status)).length}</div></div><div className="rounded-2xl border border-[#cbdcdb] bg-[#f8f4ea] p-4" data-testid="metric-admin-delivered"><div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#718187]">Delivered</div><div className="mt-2 font-display text-3xl font-bold tracking-[-0.05em]">{shipments.filter((shipment) => shipment.status === 'delivered').length}</div></div></div><div className="grid gap-8 xl:grid-cols-[0.74fr_1.26fr] xl:items-start"><section className="rounded-[24px] border border-[#cbdcdb] bg-[#f8f4ea] p-6 shadow-soft sm:p-8" aria-labelledby="new-shipment-heading"><div className="mb-7 flex items-start justify-between border-b border-[#d8e0df] pb-5"><div><div className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-[#087e9c]">New record</div><h2 id="new-shipment-heading" className="font-display text-2xl font-bold tracking-[-0.04em]">Add a shipment</h2><p className="mt-1 text-xs text-[#718187]">A clear tracking link starts with the essentials.</p></div><Plus className="h-6 w-6 text-[#087e9c]" /></div><form onSubmit={handleCreate} className="space-y-4" data-testid="form-admin-shipment"><ShipmentFields values={createForm} update={updateCreate} includeTracking /><ShipmentMediaSection media={createForm.media} onChange={(media) => setCreateForm((current) => ({ ...current, media }))} testId="panel-admin-create-media" />{notice && <div className="rounded-xl bg-[#d9eeec] px-4 py-3 text-sm font-bold text-[#075d74]" data-testid="status-admin-success">{notice}</div>}{createShipment.isError && <div className="rounded-xl bg-[#f8dfd6] px-4 py-3 text-sm font-bold text-[#8a321c]" data-testid="status-admin-error">We could not save that shipment. Check the tracking number and try again.</div>}<button type="submit" disabled={createShipment.isPending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#087e9c] px-5 py-4 text-sm font-extrabold text-[#f8f4ea] transition-colors hover:bg-[#076f8a] disabled:cursor-wait disabled:opacity-60" data-testid="button-admin-create">{createShipment.isPending ? 'Creating shipment' : 'Create shipment'} <ArrowRight className="h-4 w-4" /></button></form></section><section className="rounded-[24px] border border-[#cbdcdb] bg-[#e5f1ef] p-6 sm:p-8" aria-labelledby="shipments-heading"><div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#c2d9d6] pb-5 sm:flex-row sm:items-end"><div><div className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-[#087e9c]">Live records</div><h2 id="shipments-heading" className="font-display text-2xl font-bold tracking-[-0.04em]">Your shipments</h2></div><label className="relative block sm:w-56"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718187]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search records" className="w-full rounded-xl border border-[#bfd8d5] bg-[#f8f4ea] py-2.5 pl-9 pr-3 text-xs font-semibold text-[#172a40] outline-none focus:ring-2 focus:ring-[#087e9c]" data-testid="input-admin-search" /></label></div>{shipmentsQuery.isLoading ? <div className="space-y-3" data-testid="panel-admin-loading">{[1, 2, 3].map((item) => <div key={item} className="skeleton-line h-28 rounded-2xl" />)}</div> : shipmentsQuery.isError ? <div className="flex min-h-[260px] flex-col items-center justify-center text-center" data-testid="panel-admin-list-error"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#f5dfd5] text-[#a64f32]"><RouteIcon className="h-6 w-6" /></div><h3 className="mt-4 font-display text-xl font-bold">Records are taking a pause.</h3><p className="mt-2 max-w-xs text-sm leading-6 text-[#718187]">We could not load the shipment list. Your saved records are still safe.</p><button type="button" onClick={() => shipmentsQuery.refetch()} className="mt-5 rounded-full bg-[#087e9c] px-4 py-2.5 text-xs font-extrabold text-[#f8f4ea]" data-testid="button-retry-admin-list">Retry list</button></div> : filteredShipments.length ? <div className="space-y-3" data-testid="list-admin-shipments">{filteredShipments.map((shipment) => <article key={shipment.id} className="rounded-2xl border border-[#c6dcd9] bg-[#f8f4ea] p-4 transition-shadow hover:shadow-soft" data-testid={`admin-shipment-${shipment.id}`}><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="font-mono-custom text-xs font-medium tracking-[0.12em] text-[#087e9c]" data-testid={`text-admin-tracking-${shipment.id}`}>{shipment.trackingNumber}</div><h3 className="mt-1 font-display text-lg font-bold tracking-[-0.03em]" data-testid={`text-admin-recipient-${shipment.id}`}>{shipment.recipientName}</h3></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] ${statusTone(shipment.status)}`} data-testid={`status-admin-shipment-${shipment.id}`}>{statusLabels[shipment.status]}</span></div><div className="mt-4 grid gap-3 text-xs text-[#526476] sm:grid-cols-[1fr_1fr_auto] sm:items-end"><div><span className="font-bold text-[#718187]">Route</span><br />{shipment.origin} → {shipment.destination}</div><div><span className="font-bold text-[#718187]">Last seen</span><br />{shipment.currentLocation}</div><button type="button" onClick={() => openEdit(shipment)} className="flex items-center justify-center gap-2 rounded-lg border border-[#b8cfce] px-3 py-2 text-xs font-extrabold text-[#087e9c] transition-colors hover:bg-[#d9eeec]" data-testid={`button-edit-shipment-${shipment.id}`}>Edit record <ChevronRight className="h-3.5 w-3.5" /></button></div></article>)}</div> : <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#a9cac5] px-6 text-center" data-testid="panel-admin-empty"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#cfe7e4] text-[#087e9c]"><Truck className="h-6 w-6" /></div><h3 className="mt-4 font-display text-xl font-bold">{search ? 'No matching records' : 'No shipments yet'}</h3><p className="mt-2 max-w-xs text-sm leading-6 text-[#718187]">{search ? 'Try a tracking number, recipient, or route.' : 'Create your first shipment on the left and it will appear here.'}</p>{search && <button type="button" onClick={() => setSearch('')} className="mt-4 text-xs font-extrabold text-[#087e9c] underline underline-offset-4" data-testid="button-clear-admin-search">Clear search</button>}</div>}</section></div></main>{selectedShipment && editForm && <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#172a40]/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="edit-shipment-heading" data-testid="dialog-edit-shipment"><div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[26px] border border-[#cbdcdb] bg-[#f8f4ea] p-6 shadow-lift sm:rounded-[26px] sm:p-8"><div className="mb-7 flex items-start justify-between border-b border-[#d8e0df] pb-5"><div><div className="mb-2 font-mono-custom text-xs tracking-[0.12em] text-[#087e9c]">{selectedShipment.trackingNumber}</div><h2 id="edit-shipment-heading" className="font-display text-2xl font-bold tracking-[-0.04em]">Update the route</h2><p className="mt-1 text-xs text-[#718187]">Saving adds a visible event to the shipment timeline.</p></div><button type="button" onClick={() => { setSelectedShipment(null); setEditForm(null); }} className="rounded-full p-2 text-[#526476] hover:bg-[#e5f1ef]" aria-label="Close edit shipment" data-testid="button-close-edit-shipment"><X className="h-5 w-5" /></button></div><form onSubmit={handleUpdate} className="space-y-5" data-testid="form-edit-shipment"><ShipmentFields values={editForm} update={updateEdit} includeTracking={false} /><ShipmentMediaSection media={editForm.media} onChange={(media) => setEditForm((current) => current ? { ...current, media } : current)} testId="panel-admin-edit-media" />{updateShipment.isError && <div className="mt-4 rounded-xl bg-[#f8dfd6] px-4 py-3 text-sm font-bold text-[#8a321c]" data-testid="status-edit-error">We could not update this shipment. Check the fields and try again.</div>}{notice && <div className="mt-4 rounded-xl bg-[#d9eeec] px-4 py-3 text-sm font-bold text-[#075d74]" data-testid="status-edit-success">{notice}</div>}<div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" onClick={() => { setSelectedShipment(null); setEditForm(null); }} className="rounded-xl border border-[#b8cfce] px-5 py-3 text-sm font-extrabold text-[#526476] hover:bg-[#e5f1ef]" data-testid="button-cancel-edit-shipment">Cancel</button><button type="submit" disabled={updateShipment.isPending} className="flex items-center justify-center gap-2 rounded-xl bg-[#087e9c] px-5 py-3 text-sm font-extrabold text-[#f8f4ea] hover:bg-[#076f8a] disabled:opacity-60" data-testid="button-save-edit-shipment">{updateShipment.isPending ? 'Saving update' : 'Save update'} <Check className="h-4 w-4" /></button></div></form></div></div>}</div>;
}

function Admin() {
  const sessionQuery = useGetCurrentAdmin({ query: { retry: false, staleTime: 5 * 60 * 1000, queryKey: getGetCurrentAdminQueryKey() } });
  if (sessionQuery.isLoading) return <AdminLoading />;
  if (sessionQuery.isError || !sessionQuery.data) return <AdminLogin />;
  if (!isAuthSession(sessionQuery.data)) return <AdminLogin invalidApiResponse />;
  return <AdminDashboard session={sessionQuery.data} />;
}

function Router() {
  return <RoutedErrorBoundary><Switch><Route path="/" component={Home} /><Route path="/admin" component={Admin} /><Route component={NotFound} /></Switch></RoutedErrorBoundary>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function RootApp() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

export default RootApp;
