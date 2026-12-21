import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BarChart3, Box, Check, ChevronDown, ChevronRight, CircleHelp, Clock3, Globe2, Headphones, LockKeyhole, Mail, MapPin, Menu, PackageCheck, Phone, Quote, Route as RouteIcon, ScanLine, Search, ShieldCheck, Sparkles, Truck, Warehouse, X } from 'lucide-react';
import { getGetShipmentQueryKey, getListShipmentsQueryKey, useCreateShipment, useGetShipment, useListShipments, type Shipment, type ShipmentInput } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();

type TrackingState = 'idle' | 'loading' | 'found' | 'error';

const milestones = [
  { label: 'Collected', date: 'Mon, 14 Oct', note: 'Portland, OR', complete: true },
  { label: 'In transit', date: 'Tue, 15 Oct', note: 'I-84 corridor', complete: true },
  { label: 'Out for delivery', date: 'Today, 09:20', note: 'Boise, ID', complete: true },
  { label: 'Delivered', date: 'Expected 16:30', note: 'Your receiving dock', complete: false },
];

const faqs = [
  ['How quickly will my tracking update?', 'Most movements appear within minutes of a scan. For linehaul shipments, we also share a reliable estimated arrival window so you are never left guessing.'],
  ['Can you handle fragile or temperature-sensitive freight?', 'Yes. Tell us what your shipment needs during a quote and we will match it to the right vehicle, handling plan, and monitoring level.'],
  ['What happens if plans change mid-route?', 'A real person picks up the thread. Our operations desk coordinates the next best move and keeps every stakeholder on the same page.'],
];

const statusLabels: Record<Shipment['status'], string> = {
  created: 'Shipment created',
  collected: 'Collected',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
};

const shipmentStatuses: ShipmentInput['status'][] = ['created', 'collected', 'in_transit', 'out_for_delivery', 'delivered'];

function AppMark({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-3" data-testid="brand-cargocare">
      <span className={`relative flex h-10 w-10 items-center justify-center rounded-[13px] ${light ? 'bg-[#f6b13a] text-[#172a40]' : 'bg-[#172a40] text-[#f6b13a]'}`}>
        <span className="absolute h-5 w-5 rounded-full border-2 border-current" />
        <span className="absolute h-1.5 w-1.5 rounded-full bg-current" />
      </span>
      <span className={`font-display text-[17px] font-bold tracking-[-0.04em] ${light ? 'text-[#f9f4e9]' : 'text-[#172a40]'}`}>
        CarGo <span className={light ? 'text-[#f6b13a]' : 'text-[#087e9c]'}>Care</span>
      </span>
    </span>
  );
}

function Home() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [trackingCode, setTrackingCode] = useState('');
  const [trackingState, setTrackingState] = useState<TrackingState>('idle');
  const [submittedTrackingCode, setSubmittedTrackingCode] = useState('');
  const [quoteSubmitted, setQuoteSubmitted] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const shipmentQuery = useGetShipment(submittedTrackingCode, {
    query: {
      enabled: Boolean(submittedTrackingCode),
      retry: false,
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
    if (!submittedTrackingCode) {
      setTrackingState('idle');
    } else if (shipmentQuery.isFetching) {
      setTrackingState('loading');
    } else if (shipmentQuery.data) {
      setTrackingState('found');
    } else if (shipmentQuery.isError) {
      setTrackingState('error');
    }
  }, [shipmentQuery.data, shipmentQuery.isError, shipmentQuery.isFetching, submittedTrackingCode]);

  const handleTrack = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = trackingCode.trim().toUpperCase();
    if (!normalized) {
      setTrackingState('error');
      return;
    }
    setSubmittedTrackingCode(normalized);
  };

  const tryDemo = () => {
    setTrackingCode('CCH-284731');
    setSubmittedTrackingCode('CCH-284731');
  };

  const handleQuote = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuoteSubmitted(true);
  };

  const closeMobile = () => setMobileOpen(false);

  return (
    <div className="cargo-page min-h-[100dvh] text-[#172a40]">
      <div className="bg-[#172a40] px-5 py-2.5 text-center text-[11px] font-semibold tracking-[0.08em] text-[#dbeceb] sm:text-xs">
        <span data-testid="status-network">Now serving every major US metro with dependable door-to-door delivery.</span>
      </div>

      <header className="relative z-40 border-b border-[#d8e0df] bg-[#f8f4ea]/90 backdrop-blur-md">
        <nav className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-4 sm:px-8 lg:px-10" aria-label="Main navigation">
          <a href="#top" onClick={closeMobile} data-testid="link-brand-home"><AppMark /></a>
          <div className="hidden items-center gap-8 md:flex">
            <a href="#tracking" className="text-sm font-semibold text-[#526476] transition-colors hover:text-[#087e9c]" data-testid="link-track-nav">Track a shipment</a>
            <a href="#services" className="text-sm font-semibold text-[#526476] transition-colors hover:text-[#087e9c]" data-testid="link-services-nav">What we move</a>
            <a href="#process" className="text-sm font-semibold text-[#526476] transition-colors hover:text-[#087e9c]" data-testid="link-process-nav">How it works</a>
            <a href="#about" className="text-sm font-semibold text-[#526476] transition-colors hover:text-[#087e9c]" data-testid="link-about-nav">Why CarGo Care</a>
          </div>
          <div className="hidden items-center gap-5 md:flex">
            <a href="#contact" className="flex items-center gap-2 text-sm font-bold text-[#172a40] transition-colors hover:text-[#087e9c]" data-testid="link-contact-nav"><Phone className="h-4 w-4" /> (503) 555-0184</a>
            <a href="#quote" className="group flex items-center gap-2 rounded-full bg-[#087e9c] px-5 py-3 text-sm font-extrabold text-[#f9f4e9] shadow-[0_7px_0_#065d74] transition-all hover:-translate-y-0.5 hover:shadow-[0_9px_0_#065d74] active:translate-y-1 active:shadow-[0_4px_0_#065d74]" data-testid="link-quote-nav">
              Get a quote <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </a>
          </div>
          <button type="button" className="rounded-lg p-2 text-[#172a40] md:hidden" onClick={() => setMobileOpen((open) => !open)} aria-label="Toggle navigation" data-testid="button-toggle-menu">
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </nav>
        {mobileOpen && (
          <div className="absolute left-0 right-0 top-full border-b border-[#d8e0df] bg-[#f8f4ea] px-5 pb-5 shadow-lg md:hidden">
            <div className="flex flex-col gap-1 pt-2">
              {[
                ['Track a shipment', '#tracking', 'link-track-mobile'],
                ['What we move', '#services', 'link-services-mobile'],
                ['How it works', '#process', 'link-process-mobile'],
                ['Why CarGo Care', '#about', 'link-about-mobile'],
              ].map(([label, href, testId]) => (
                <a key={testId} href={href} onClick={closeMobile} className="border-b border-[#d8e0df] py-3 text-sm font-bold text-[#526476]" data-testid={testId}>{label}</a>
              ))}
              <a href="#quote" onClick={closeMobile} className="mt-3 flex items-center justify-center gap-2 rounded-full bg-[#087e9c] px-5 py-3 text-sm font-extrabold text-[#f9f4e9]" data-testid="link-quote-mobile">Get a quote <ArrowRight className="h-4 w-4" /></a>
            </div>
          </div>
        )}
      </header>

      <main id="top">
        <section className="hero-grid relative overflow-hidden border-b border-[#d8e0df]">
          <div className="mx-auto grid max-w-[1240px] gap-12 px-5 pb-20 pt-14 sm:px-8 sm:pt-20 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:gap-14 lg:px-10 lg:pb-28 lg:pt-24">
            <div className="hero-entrance">
              <div className="mb-6 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]"><span className="h-2 w-2 rounded-full bg-[#f6b13a]" /> Your freight, in good hands</div>
              <h1 className="font-display max-w-[610px] text-[3.35rem] font-bold leading-[0.98] tracking-[-0.065em] text-[#172a40] sm:text-6xl lg:text-[5.25rem]">
                The calm behind every <span className="text-[#087e9c]">delivery.</span>
              </h1>
              <p className="mt-7 max-w-[510px] text-[17px] leading-8 text-[#526476] sm:text-lg">
                CarGo Care moves the things your business cannot do without — with clear updates, careful handling, and a team that answers when it matters.
              </p>
              <div className="mt-9 flex flex-col gap-4 sm:flex-row sm:items-center">
                <a href="#tracking" className="group flex w-fit items-center gap-3 rounded-full bg-[#f6b13a] px-6 py-4 text-sm font-extrabold text-[#172a40] shadow-[0_7px_0_#d88d1d] transition-all hover:-translate-y-0.5 hover:shadow-[0_9px_0_#d88d1d] active:translate-y-1 active:shadow-[0_4px_0_#d88d1d]" data-testid="link-track-hero">
                  Track your shipment <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </a>
                <a href="#process" className="group flex w-fit items-center gap-2 px-1 py-3 text-sm font-bold text-[#172a40]" data-testid="link-process-hero">
                  See how we work <ChevronRight className="h-4 w-4 text-[#087e9c] transition-transform group-hover:translate-x-1" />
                </a>
              </div>
              <div className="mt-12 flex items-center gap-4 border-t border-[#d8e0df] pt-5">
                <div className="flex -space-x-2">
                  {['JR', 'AM', 'SL'].map((initials, index) => <span key={initials} className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#f8f4ea] text-[10px] font-extrabold ${index === 1 ? 'bg-[#a9d7d6]' : index === 2 ? 'bg-[#f6b13a]' : 'bg-[#c5d1da]'}`} data-testid={`avatar-operator-${index}`}>{initials}</span>)}
                </div>
                <p className="text-xs leading-5 text-[#526476]"><span className="font-extrabold text-[#172a40]">Real people, on call.</span><br />Our operations desk is here 24/7.</p>
              </div>
            </div>

            <div className="hero-entrance-delay relative">
              <div className="absolute -right-3 -top-4 z-10 rounded-2xl border border-[#d8e0df] bg-[#f8f4ea] px-4 py-3 shadow-soft sm:right-5 sm:-top-6">
                <div className="flex items-center gap-2 text-xs font-bold text-[#087e9c]"><span className="relative flex h-2.5 w-2.5"><span className="status-pulse absolute inset-0 rounded-full bg-[#f6b13a]" /><span className="relative h-2.5 w-2.5 rounded-full bg-[#f6b13a]" /></span> Live route visibility</div>
              </div>
              <div className="overflow-hidden rounded-[26px] border border-[#c8d9d9] bg-[#d9eef0] shadow-lift">
                <div className="relative h-[275px] overflow-hidden sm:h-[355px]">
                  <svg viewBox="0 0 620 400" className="h-full w-full" role="img" aria-label="Illustrated route from Portland to Boise">
                    <path className="map-water" d="M0 0h620v400H0z" />
                    <path className="map-land" d="M0 56c48-19 72 5 106-3 33-8 40-32 81-19 39 12 53 3 87 22 37 21 48-9 83 0 38 9 54-16 90 8 28 19 47 4 81 20 37 17 57 5 92 23v293H0z" />
                    <path className="map-land" d="M0 245c38-12 59 13 94-3 32-14 56 9 90-2 30-10 48 18 84 10 34-8 54 6 83 2 32-4 59 22 90 10 30-12 45 7 78-3 33-9 65 13 101 2v139H0z" />
                    <path d="M72 0c30 69 18 104 54 144 34 38 10 93 43 130 31 34 36 82 50 126M400 0c-13 51-5 76 17 111 22 36-1 82 22 120 22 37 65 49 61 169" fill="none" stroke="#c1d9d9" strokeWidth="2" strokeDasharray="3 7" />
                    <path className="map-route route-line" d="M136 108 C196 142 219 188 286 190 S362 214 397 261 S443 300 493 309" />
                    <path d="M143 113 C182 141 219 173 283 191" fill="none" stroke="#168ba3" strokeWidth="3" strokeLinecap="round" opacity=".25" />
                    <circle cx="136" cy="108" r="9" fill="#172a40" stroke="#f8f4ea" strokeWidth="4" />
                    <circle cx="493" cy="309" r="9" fill="#087e9c" stroke="#f8f4ea" strokeWidth="4" />
                    <circle cx="397" cy="261" r="7" fill="#f6b13a" stroke="#f8f4ea" strokeWidth="3" />
                    <g transform="translate(214 155)"><rect width="112" height="35" rx="10" fill="#f8f4ea" /><text x="14" y="22" fill="#172a40" fontSize="12" fontWeight="700">On the move</text></g>
                    <g transform="translate(75 59)"><text fill="#526476" fontSize="12" fontWeight="700">PORTLAND</text></g>
                    <g transform="translate(452 336)"><text fill="#526476" fontSize="12" fontWeight="700">BOISE</text></g>
                    <g transform="translate(360 285)"><text fill="#799294" fontSize="10" fontWeight="600">I-84</text></g>
                  </svg>
                  <div className="absolute bottom-4 left-4 rounded-xl border border-[#d8e0df] bg-[#f8f4ea]/95 px-3 py-2 backdrop-blur-sm">
                    <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#526476]"><Truck className="h-3.5 w-3.5 text-[#087e9c]" /> Route 84 · westbound</div>
                  </div>
                </div>
                <div className="grid grid-cols-[1fr_auto] items-center gap-4 bg-[#172a40] px-5 py-5 text-[#f8f4ea] sm:px-7">
                  <div>
                    <div className="font-mono-custom text-[10px] uppercase tracking-[0.15em] text-[#99b4ba]">Next arrival window</div>
                    <div className="mt-1 font-display text-xl font-bold tracking-[-0.03em]">Today · 16:00—16:30</div>
                  </div>
                  <div className="text-right"><div className="text-xs text-[#99b4ba]">Shipment</div><div className="font-mono-custom text-sm font-medium text-[#f6b13a]">CCH-284731</div></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-[#d8e0df] bg-[#f0eee6]" aria-label="Company highlights">
          <div className="mx-auto grid max-w-[1240px] grid-cols-2 divide-x divide-[#d8e0df] sm:grid-cols-4 sm:px-8 lg:px-10">
            {[
              ['24/7', 'operations desk', <Headphones key="headphones" />],
              ['47 states', 'covered daily', <Globe2 key="globe" />],
              ['98.6%', 'on-time arrival', <Clock3 key="clock" />],
              ['1 partner', 'from pickup to dropoff', <PackageCheck key="package" />],
            ].map(([stat, label, icon], index) => (
              <div key={label as string} className={`flex items-center gap-3 px-4 py-5 sm:justify-center sm:px-5 sm:py-7 ${index > 1 ? 'border-t border-[#d8e0df] sm:border-t-0' : ''}`} data-testid={`metric-${index}`}>
                <span className="hidden h-9 w-9 items-center justify-center rounded-full bg-[#d4e8e6] text-[#087e9c] sm:flex">{icon}</span>
                <div><div className="font-display text-xl font-bold tracking-[-0.04em] text-[#172a40] sm:text-2xl">{stat}</div><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#718187] sm:text-xs">{label}</div></div>
              </div>
            ))}
          </div>
        </section>

        <section id="tracking" className="scroll-mt-8 px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
          <div className="mx-auto max-w-[1240px]">
            <div className="reveal mb-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]">Shipment visibility</div><h2 className="font-display max-w-[560px] text-4xl font-bold leading-[1.03] tracking-[-0.055em] text-[#172a40] sm:text-5xl">Know where it is.<br /><span className="text-[#087e9c]">Know what happens next.</span></h2></div>
              <p className="max-w-[320px] text-sm leading-6 text-[#526476]">One tracking number. Every handoff, scan, and arrival window in plain language.</p>
            </div>
            <div className="reveal delay-1 grid overflow-hidden rounded-[24px] border border-[#cbdcdb] bg-[#e5f1ef] shadow-soft lg:grid-cols-[0.78fr_1.22fr]">
              <div className="bg-[#087e9c] p-6 text-[#f8f4ea] sm:p-9">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-[#bce5df]"><ScanLine className="h-4 w-4" /> Track in real time</div>
                <h3 className="font-display mt-7 text-3xl font-bold leading-tight tracking-[-0.05em]">Your shipment has a story. We show you every chapter.</h3>
                <p className="mt-5 text-sm leading-6 text-[#d7f0ec]">Enter the number from your confirmation email to see the latest movement and delivery plan.</p>
                <form onSubmit={handleTrack} className="mt-8" data-testid="form-track-shipment">
                  <label htmlFor="tracking-number" className="mb-2 block text-xs font-bold text-[#d7f0ec]">Tracking number</label>
                  <div className="flex items-center rounded-xl bg-[#f8f4ea] p-1.5 focus-within:ring-2 focus-within:ring-[#f6b13a]">
                    <Search className="ml-3 h-4 w-4 text-[#718187]" />
                    <input id="tracking-number" value={trackingCode} onChange={(event) => { setTrackingCode(event.target.value); setTrackingState('idle'); }} placeholder="CCH-284731" className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm font-semibold text-[#172a40] outline-none placeholder:text-[#99a9ad]" data-testid="input-tracking-number" />
                    <button type="submit" className="rounded-lg bg-[#f6b13a] px-4 py-3 text-xs font-extrabold text-[#172a40] transition-transform hover:-translate-y-0.5 active:translate-y-0" data-testid="button-track-shipment">{trackingState === 'loading' ? 'Checking' : 'Track'}</button>
                  </div>
                </form>
                <button type="button" onClick={tryDemo} className="mt-4 text-xs font-bold text-[#f6dd9e] underline decoration-[#f6b13a] underline-offset-4 hover:text-[#f8f4ea]" data-testid="button-demo-tracking">Try the demo tracking number</button>
                {trackingState === 'error' && <div className="mt-4 rounded-lg bg-[#075d74] px-3 py-2 text-xs font-semibold text-[#f8e1b4]" data-testid="status-tracking-error">We could not find that number. Try CCH-284731.</div>}
              </div>
              <div className="p-6 sm:p-9">
                {trackingState === 'found' || trackingState === 'loading' ? (
                  <div data-testid="panel-tracking-result">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#cbdcdb] pb-6">
                      <div><div className="font-mono-custom text-xs font-medium tracking-[0.12em] text-[#087e9c]" data-testid="text-tracking-code">{submittedTrackingCode}</div><h3 className="mt-2 font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">{trackingState === 'loading' ? 'Locating your shipment…' : shipmentQuery.data ? statusLabels[shipmentQuery.data.status] : 'Shipment found'}</h3></div>
                      <span className="rounded-full bg-[#f6b13a]/30 px-3 py-1.5 text-xs font-extrabold text-[#8e5c0a]" data-testid="status-tracking-found">{trackingState === 'loading' ? 'Updating' : shipmentQuery.data?.status === 'delivered' ? 'Delivered' : 'In progress'}</span>
                    </div>
                    {shipmentQuery.data && (
                      <div className="mt-6 grid gap-3 rounded-2xl border border-[#cbdcdb] bg-[#f8f4ea] p-4 sm:grid-cols-3" data-testid="panel-shipment-summary">
                        <div><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#718187]">From</div><div className="mt-1 text-sm font-bold text-[#172a40]">{shipmentQuery.data.origin}</div></div>
                        <div><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#718187]">To</div><div className="mt-1 text-sm font-bold text-[#172a40]">{shipmentQuery.data.destination}</div></div>
                        <div><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#718187]">Last seen</div><div className="mt-1 text-sm font-bold text-[#172a40]">{shipmentQuery.data.currentLocation}</div></div>
                      </div>
                    )}
                    <div className="mt-7 space-y-0">
                      {milestones.map((item, index) => (
                        <div key={item.label} className="relative flex gap-4 pb-6 last:pb-0" data-testid={`row-milestone-${index}`}>
                          {index < milestones.length - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-[#b7d1cf]" />}
                          <span className={`relative z-10 mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${item.complete ? 'border-[#087e9c] bg-[#087e9c] text-[#f8f4ea]' : 'border-[#aac6c4] bg-[#e5f1ef]'}`}>{item.complete && <Check className="h-2.5 w-2.5" strokeWidth={4} />}</span>
                          <div className="flex flex-1 items-start justify-between gap-3"><div><div className={`text-sm font-bold ${item.complete ? 'text-[#172a40]' : 'text-[#718187]'}`}>{item.label}</div><div className="mt-1 text-xs text-[#718187]">{item.note}</div></div><div className="text-right font-mono-custom text-[10px] text-[#718187]">{item.date}</div></div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-7 flex items-center gap-2 border-t border-[#cbdcdb] pt-5 text-xs font-semibold text-[#526476]"><LockKeyhole className="h-4 w-4 text-[#087e9c]" /> Updates are encrypted and shared only with your team.</div>
                  </div>
                ) : (
                  <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#cfe7e4] text-[#087e9c]"><RouteIcon className="h-7 w-7" /></div>
                    <h3 className="mt-5 font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">A clear view, on demand.</h3>
                    <p className="mt-2 max-w-[300px] text-sm leading-6 text-[#718187]">Your delivery timeline will appear here. No jargon, no chasing down updates.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <section id="services" className="scroll-mt-8 bg-[#172a40] px-5 py-20 text-[#f8f4ea] sm:px-8 lg:px-10 lg:py-28">
          <div className="mx-auto max-w-[1240px]">
            <div className="reveal grid gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:items-end">
              <div><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#f6b13a]">Built around your work</div><h2 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.055em] sm:text-5xl">Not just a truck.<br /><span className="text-[#7fd0d0]">A better handoff.</span></h2></div>
              <p className="max-w-[520px] text-[15px] leading-7 text-[#b9cdd0] lg:justify-self-end">From one pallet to a recurring lane, our service flexes around the details that make your operation different.</p>
            </div>
            <div className="reveal delay-1 mt-14 grid gap-px overflow-hidden rounded-[20px] border border-[#385263] bg-[#385263] sm:grid-cols-2 lg:grid-cols-4">
              {[
                [<Truck key="truck" />, 'Dedicated delivery', 'A vehicle and crew focused on getting your freight there safely, without the mystery miles.'],
                [<Warehouse key="warehouse" />, 'Cross-dock & storage', 'Short-term space, careful staging, and a clean next move when timing gets complicated.'],
                [<BarChart3 key="chart" />, 'Recurring routes', 'Reliable capacity for the lanes you run every week, with reporting that earns its place.'],
                [<Headphones key="support" />, 'Human support', 'One operations desk that knows your shipment and picks up when the plan changes.'],
              ].map(([icon, title, body], index) => (
                <article key={title as string} className="group bg-[#1d3447] p-6 transition-colors hover:bg-[#244356] sm:p-7" data-testid={`card-service-${index}`}>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#315668] text-[#f6b13a] transition-transform group-hover:-translate-y-1">{icon}</div>
                  <h3 className="mt-9 font-display text-xl font-bold tracking-[-0.035em]">{title as string}</h3>
                  <p className="mt-3 text-sm leading-6 text-[#b9cdd0]">{body as string}</p>
                  <div className="mt-7 flex items-center gap-2 text-xs font-bold text-[#7fd0d0]">Learn more <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" /></div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="process" className="scroll-mt-8 px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
          <div className="mx-auto max-w-[1240px]">
            <div className="reveal flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]">A steadier way forward</div><h2 className="font-display max-w-[610px] text-4xl font-bold leading-[1.04] tracking-[-0.055em] text-[#172a40] sm:text-5xl">Good logistics should feel <span className="text-[#087e9c]">unremarkable.</span></h2></div><p className="max-w-[305px] text-sm leading-6 text-[#526476]">The right shipment arrives. The right person knows why. That is the whole point.</p></div>
            <div className="reveal delay-1 mt-14 grid gap-0 border-y border-[#d8e0df] md:grid-cols-3">
              {[
                ['01', 'Tell us the real brief', 'A two-minute conversation about what is moving, when it matters, and what could go wrong.'],
                ['02', 'We make the plan visible', 'You get the right service, a clear price, and a live link your whole team can trust.'],
                ['03', 'We stay with the handoff', 'Our crew moves the freight. Our desk watches the details. You get on with your day.'],
              ].map(([number, title, body], index) => (
                <article key={number} className={`relative py-8 md:px-8 md:py-10 ${index !== 0 ? 'border-t border-[#d8e0df] md:border-l md:border-t-0' : 'md:pl-0'}`} data-testid={`step-process-${index}`}>
                  <div className="font-mono-custom text-xs font-medium tracking-[0.17em] text-[#f0a72d]">{number}</div>
                  <h3 className="mt-7 font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">{title}</h3>
                  <p className="mt-3 max-w-[290px] text-sm leading-6 text-[#526476]">{body}</p>
                  {index === 0 && <div className="absolute right-7 top-10 hidden text-[#c0d5d3] md:block"><ArrowRight className="h-5 w-5" /></div>}
                  {index === 1 && <div className="absolute right-7 top-10 hidden text-[#c0d5d3] md:block"><ArrowRight className="h-5 w-5" /></div>}
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="about" className="scroll-mt-8 border-y border-[#d8e0df] bg-[#e5f1ef] px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
          <div className="mx-auto grid max-w-[1240px] gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-20">
            <div className="reveal relative overflow-hidden rounded-[23px] bg-[#cadfdb] p-6 sm:p-9">
              <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full border-[24px] border-[#b2d4d1]" />
              <div className="relative">
                <div className="flex items-center justify-between border-b border-[#a9cac5] pb-5"><span className="font-mono-custom text-[10px] font-medium uppercase tracking-[0.15em] text-[#526f72]">Operations note · 08:42</span><Sparkles className="h-4 w-4 text-[#f0a72d]" /></div>
                <blockquote className="mt-12 font-display text-3xl font-bold leading-[1.08] tracking-[-0.055em] text-[#172a40] sm:text-[2.65rem]">“The best update is the one you do not have to ask for.”</blockquote>
                <div className="mt-12 flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f6b13a] font-display text-sm font-bold text-[#172a40]">MC</div><div><div className="text-sm font-extrabold text-[#172a40]">Maya Chen</div><div className="text-xs text-[#526f72]">Operations lead · Portland</div></div></div>
              </div>
            </div>
            <div className="reveal delay-1"><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]">The CarGo Care difference</div><h2 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.055em] text-[#172a40] sm:text-5xl">Visibility is a service, not a feature.</h2><p className="mt-6 text-[15px] leading-7 text-[#526476]">A tracking link cannot fix a missed handoff. We pair useful technology with people who take ownership, so your customer experience stays steady when the road does not.</p>
              <div className="mt-8 space-y-4">
                {['One accountable team from dock to doorstep', 'Arrival windows that reflect the real route', 'Updates written for people, not logistics software'].map((item, index) => <div key={item} className="flex items-center gap-3 text-sm font-bold text-[#172a40]" data-testid={`text-difference-${index}`}><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#087e9c] text-[#f8f4ea]"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>{item}</div>)}
              </div>
              <a href="#quote" className="group mt-9 flex w-fit items-center gap-2 text-sm font-extrabold text-[#087e9c]" data-testid="link-about-quote">Work with a steadier partner <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></a>
            </div>
          </div>
        </section>

        <section className="px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
          <div className="mx-auto max-w-[1240px]">
            <div className="reveal grid gap-7 lg:grid-cols-[0.78fr_1.22fr]">
              <div><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]">Questions, answered</div><h2 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.055em] text-[#172a40] sm:text-5xl">No fine print<br />fog.</h2><p className="mt-5 max-w-[300px] text-sm leading-6 text-[#526476]">Still curious? Our team would rather have the conversation than make you search for it.</p><a href="#contact" className="mt-7 flex w-fit items-center gap-2 text-sm font-extrabold text-[#087e9c]" data-testid="link-faq-contact">Ask our team <ArrowRight className="h-4 w-4" /></a></div>
              <div className="border-t border-[#d8e0df]">
                {faqs.map(([question, answer], index) => <div key={question} className="border-b border-[#d8e0df]" data-testid={`faq-item-${index}`}><button type="button" onClick={() => setOpenFaq(openFaq === index ? null : index)} className="flex w-full items-center justify-between gap-5 py-5 text-left font-display text-lg font-bold tracking-[-0.03em] text-[#172a40]" data-testid={`button-faq-${index}`}><span>{question}</span><ChevronDown className={`h-5 w-5 shrink-0 text-[#087e9c] transition-transform ${openFaq === index ? 'rotate-180' : ''}`} /></button>{openFaq === index && <p className="max-w-[650px] pb-6 pr-8 text-sm leading-6 text-[#526476]" data-testid={`text-faq-answer-${index}`}>{answer}</p>}</div>)}
              </div>
            </div>
          </div>
        </section>

        <section id="quote" className="scroll-mt-8 bg-[#f6b13a] px-5 py-20 sm:px-8 lg:px-10 lg:py-24">
          <div className="mx-auto grid max-w-[1240px] gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
            <div className="reveal"><div className="mb-3 text-xs font-bold uppercase tracking-[0.17em] text-[#775017]">Let’s move something</div><h2 className="font-display text-4xl font-bold leading-[1.02] tracking-[-0.06em] text-[#172a40] sm:text-6xl">A better day<br />starts here.</h2><p className="mt-6 max-w-[380px] text-[15px] leading-7 text-[#49391e]">Tell us what is moving. We will tell you the clearest way to get it there.</p><div id="contact" className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm font-bold text-[#172a40]"><a href="tel:15035550184" className="flex items-center gap-2 hover:underline" data-testid="link-phone-footer"><Phone className="h-4 w-4" /> (503) 555-0184</a><a href="mailto:hello@cargocarehub.com" className="flex items-center gap-2 hover:underline" data-testid="link-email-footer"><Mail className="h-4 w-4" /> hello@cargocarehub.com</a></div></div>
            <div className="reveal delay-1 rounded-[22px] bg-[#f8f4ea] p-6 shadow-lift sm:p-8">
              {quoteSubmitted ? <div className="flex min-h-[300px] flex-col items-center justify-center text-center" data-testid="panel-quote-success"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#cde8e4] text-[#087e9c]"><Check className="h-7 w-7" strokeWidth={3} /></div><h3 className="mt-5 font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">We have your note.</h3><p className="mt-2 max-w-[310px] text-sm leading-6 text-[#526476]">A CarGo Care specialist will reach out shortly to learn the details and shape a clear next step.</p><button type="button" onClick={() => setQuoteSubmitted(false)} className="mt-6 text-sm font-extrabold text-[#087e9c] underline underline-offset-4" data-testid="button-new-quote">Send another request</button></div> : <form onSubmit={handleQuote} data-testid="form-quote"><div className="mb-7 flex items-center justify-between border-b border-[#d8e0df] pb-5"><div><h3 className="font-display text-2xl font-bold tracking-[-0.04em] text-[#172a40]">Start a conversation</h3><p className="mt-1 text-xs text-[#718187]">No pressure. Just a clear next step.</p></div><Box className="h-6 w-6 text-[#087e9c]" /></div><div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-bold text-[#526476]">Your name<input required name="name" className="mt-2 w-full rounded-xl border border-[#cbdcdb] bg-[#f0eee6] px-3.5 py-3 text-sm text-[#172a40] outline-none transition-shadow focus:ring-2 focus:ring-[#087e9c]" placeholder="Avery Morgan" data-testid="input-quote-name" /></label><label className="text-xs font-bold text-[#526476]">Work email<input required type="email" name="email" className="mt-2 w-full rounded-xl border border-[#cbdcdb] bg-[#f0eee6] px-3.5 py-3 text-sm text-[#172a40] outline-none transition-shadow focus:ring-2 focus:ring-[#087e9c]" placeholder="avery@company.com" data-testid="input-quote-email" /></label></div><label className="mt-4 block text-xs font-bold text-[#526476]">What are you moving?<textarea required name="details" rows={3} className="mt-2 w-full resize-none rounded-xl border border-[#cbdcdb] bg-[#f0eee6] px-3.5 py-3 text-sm text-[#172a40] outline-none transition-shadow focus:ring-2 focus:ring-[#087e9c]" placeholder="A recurring lane, a time-sensitive pallet, a question…" data-testid="input-quote-details" /></label><button type="submit" className="group mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#087e9c] px-5 py-3.5 text-sm font-extrabold text-[#f8f4ea] transition-all hover:bg-[#076f8a] active:translate-y-px" data-testid="button-submit-quote">Send to our team <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></button><div className="mt-4 flex items-center justify-center gap-2 text-[10px] font-semibold text-[#718187]"><ShieldCheck className="h-3.5 w-3.5 text-[#087e9c]" /> Your details stay with our team.</div></form>}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#172a40] px-5 py-10 text-[#f8f4ea] sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-[1240px] flex-col justify-between gap-8 md:flex-row md:items-end">
          <div><a href="#top" data-testid="link-brand-footer"><AppMark light /></a><p className="mt-5 max-w-[280px] text-xs leading-5 text-[#9fb7ba]">Dependable movement for the moments that keep business moving.</p></div>
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-xs font-bold text-[#c0d4d5]"><a href="#tracking" className="transition-colors hover:text-[#f6b13a]" data-testid="link-track-footer">Track a shipment</a><a href="#services" className="transition-colors hover:text-[#f6b13a]" data-testid="link-services-footer">Services</a><a href="#quote" className="transition-colors hover:text-[#f6b13a]" data-testid="link-quote-footer">Contact</a><a href="/admin" className="transition-colors hover:text-[#f6b13a]" data-testid="link-admin-footer">Manage shipments</a></div>
          <div className="flex items-center gap-2 text-right text-[10px] uppercase tracking-[0.13em] text-[#799699]"><MapPin className="h-3.5 w-3.5" /> Portland · Boise · Everywhere in between</div>
        </div>
        <div className="mx-auto mt-9 max-w-[1240px] border-t border-[#385263] pt-5 text-[10px] text-[#799699]">© 2024 CarGo Care Hub. Clear routes. Careful hands.</div>
      </footer>
    </div>
  );
}

const initialShipmentForm: {
  trackingNumber: string;
  origin: string;
  destination: string;
  recipientName: string;
  serviceType: string;
  status: ShipmentInput['status'];
  currentLocation: string;
  estimatedDelivery: string;
  notes: string;
} = {
  trackingNumber: '',
  origin: '',
  destination: '',
  recipientName: '',
  serviceType: 'Dedicated delivery',
  status: 'created',
  currentLocation: '',
  estimatedDelivery: '',
  notes: '',
};

function Admin() {
  const queryClient = useQueryClient();
  const shipmentsQuery = useListShipments({
    query: { refetchOnMount: 'always', queryKey: getListShipmentsQueryKey() },
  });
  const createShipment = useCreateShipment({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListShipmentsQueryKey() });
        setForm(initialShipmentForm);
        setSavedMessage('Shipment created and ready to track.');
      },
    },
  });
  const [form, setForm] = useState(initialShipmentForm);
  const [savedMessage, setSavedMessage] = useState('');

  const updateField = (field: keyof typeof initialShipmentForm, value: string) => {
    setSavedMessage('');
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload: ShipmentInput = {
      trackingNumber: form.trackingNumber.trim().toUpperCase(),
      origin: form.origin.trim(),
      destination: form.destination.trim(),
      recipientName: form.recipientName.trim(),
      serviceType: form.serviceType.trim(),
      status: form.status,
      currentLocation: form.currentLocation.trim(),
      estimatedDelivery: form.estimatedDelivery ? new Date(form.estimatedDelivery).toISOString() : null,
      notes: form.notes.trim() || null,
    };
    createShipment.mutate({ data: payload });
  };

  return (
    <div className="min-h-[100dvh] bg-[#f0eee6] text-[#172a40]">
      <header className="border-b border-[#d8e0df] bg-[#f8f4ea]">
        <nav className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-4 sm:px-8 lg:px-10" aria-label="Admin navigation">
          <a href="/" data-testid="link-admin-brand"><AppMark /></a>
          <div className="flex items-center gap-3 sm:gap-6">
            <span className="hidden text-xs font-bold uppercase tracking-[0.14em] text-[#718187] sm:inline">Operations desk</span>
            <a href="/#tracking" className="rounded-full border border-[#b8cfce] px-4 py-2 text-xs font-extrabold text-[#087e9c] transition-colors hover:bg-[#d9eeec]" data-testid="link-admin-public">View public site</a>
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 lg:px-10 lg:py-16">
        <div className="mb-10 max-w-2xl">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.17em] text-[#087e9c]"><span className="h-2 w-2 rounded-full bg-[#f6b13a]" /> Shipment control</div>
          <h1 className="font-display text-4xl font-bold leading-[1.04] tracking-[-0.055em] sm:text-6xl">Add a shipment.<br /><span className="text-[#087e9c]">Make its route visible.</span></h1>
          <p className="mt-5 max-w-xl text-[15px] leading-7 text-[#526476]">Create a tracking record below. Customers can then use the tracking number on the public site to see the latest location and delivery status.</p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          <section className="rounded-[24px] border border-[#cbdcdb] bg-[#f8f4ea] p-6 shadow-soft sm:p-8" aria-labelledby="new-shipment-heading">
            <div className="mb-7 flex items-start justify-between border-b border-[#d8e0df] pb-5">
              <div><h2 id="new-shipment-heading" className="font-display text-2xl font-bold tracking-[-0.04em]">New shipment</h2><p className="mt-1 text-xs text-[#718187]">All fields marked required must be completed.</p></div>
              <Box className="h-6 w-6 text-[#087e9c]" />
            </div>
            <form onSubmit={handleCreate} className="space-y-4" data-testid="form-admin-shipment">
              <label className="block text-xs font-bold text-[#526476]">Tracking number <input required value={form.trackingNumber} onChange={(event) => updateField('trackingNumber', event.target.value)} placeholder="CCH-284731" className="admin-input" data-testid="input-admin-tracking-number" /></label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-bold text-[#526476]">Recipient name <input required value={form.recipientName} onChange={(event) => updateField('recipientName', event.target.value)} placeholder="Avery Morgan" className="admin-input" data-testid="input-admin-recipient" /></label>
                <label className="block text-xs font-bold text-[#526476]">Service type <input required value={form.serviceType} onChange={(event) => updateField('serviceType', event.target.value)} placeholder="Dedicated delivery" className="admin-input" data-testid="input-admin-service" /></label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-bold text-[#526476]">Origin <input required value={form.origin} onChange={(event) => updateField('origin', event.target.value)} placeholder="Portland, OR" className="admin-input" data-testid="input-admin-origin" /></label>
                <label className="block text-xs font-bold text-[#526476]">Destination <input required value={form.destination} onChange={(event) => updateField('destination', event.target.value)} placeholder="Boise, ID" className="admin-input" data-testid="input-admin-destination" /></label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-bold text-[#526476]">Current location <input required value={form.currentLocation} onChange={(event) => updateField('currentLocation', event.target.value)} placeholder="Ontario, OR" className="admin-input" data-testid="input-admin-location" /></label>
                <label className="block text-xs font-bold text-[#526476]">Status <select value={form.status} onChange={(event) => updateField('status', event.target.value)} className="admin-input" data-testid="select-admin-status">{shipmentStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
              </div>
              <label className="block text-xs font-bold text-[#526476]">Estimated delivery <input type="datetime-local" value={form.estimatedDelivery} onChange={(event) => updateField('estimatedDelivery', event.target.value)} className="admin-input" data-testid="input-admin-estimated-delivery" /></label>
              <label className="block text-xs font-bold text-[#526476]">Internal note <textarea value={form.notes} onChange={(event) => updateField('notes', event.target.value)} rows={3} placeholder="Gate code, handling note, or customer context" className="admin-input resize-none" data-testid="textarea-admin-notes" /></label>
              {savedMessage && <div className="rounded-xl bg-[#d9eeec] px-4 py-3 text-sm font-bold text-[#075d74]" data-testid="status-admin-success">{savedMessage}</div>}
              {createShipment.isError && <div className="rounded-xl bg-[#f8dfd6] px-4 py-3 text-sm font-bold text-[#8a321c]" data-testid="status-admin-error">We could not save that shipment. Check the tracking number and try again.</div>}
              <button type="submit" disabled={createShipment.isPending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#087e9c] px-5 py-4 text-sm font-extrabold text-[#f8f4ea] transition-colors hover:bg-[#076f8a] disabled:cursor-wait disabled:opacity-60" data-testid="button-admin-create">{createShipment.isPending ? 'Creating shipment…' : 'Create shipment'} <ArrowRight className="h-4 w-4" /></button>
            </form>
          </section>

          <section className="rounded-[24px] border border-[#cbdcdb] bg-[#e5f1ef] p-6 sm:p-8" aria-labelledby="shipments-heading">
            <div className="mb-7 flex items-end justify-between gap-4 border-b border-[#c2d9d6] pb-5">
              <div><div className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-[#087e9c]">Live records</div><h2 id="shipments-heading" className="font-display text-2xl font-bold tracking-[-0.04em]">Your shipments</h2></div>
              <span className="rounded-full bg-[#cce7e3] px-3 py-1.5 text-xs font-extrabold text-[#075d74]" data-testid="text-shipment-count">{shipmentsQuery.data?.length ?? 0} total</span>
            </div>
            {shipmentsQuery.isLoading ? <div className="flex min-h-[220px] items-center justify-center text-sm font-semibold text-[#718187]">Loading shipment records…</div> : shipmentsQuery.data?.length ? <div className="space-y-3">{shipmentsQuery.data.map((shipment) => <article key={shipment.id} className="rounded-2xl border border-[#c6dcd9] bg-[#f8f4ea] p-4 transition-shadow hover:shadow-soft" data-testid={`admin-shipment-${shipment.id}`}><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="font-mono-custom text-xs font-medium tracking-[0.12em] text-[#087e9c]">{shipment.trackingNumber}</div><h3 className="mt-1 font-display text-lg font-bold tracking-[-0.03em]">{shipment.recipientName}</h3></div><span className="rounded-full bg-[#f6b13a]/30 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#8e5c0a]">{statusLabels[shipment.status]}</span></div><div className="mt-4 grid gap-2 text-xs text-[#526476] sm:grid-cols-2"><div><span className="font-bold text-[#718187]">Route</span><br />{shipment.origin} → {shipment.destination}</div><div><span className="font-bold text-[#718187]">Last seen</span><br />{shipment.currentLocation}</div></div></article>)}</div> : <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#a9cac5] px-6 text-center"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#cfe7e4] text-[#087e9c]"><Truck className="h-6 w-6" /></div><h3 className="mt-4 font-display text-xl font-bold">No shipments yet</h3><p className="mt-2 max-w-xs text-sm leading-6 text-[#718187]">Create your first shipment on the left and it will appear here.</p></div>}
          </section>
        </div>
      </main>
    </div>
  );
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/admin" component={Admin} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function RootApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default RootApp;