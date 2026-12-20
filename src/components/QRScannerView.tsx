import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Camera,
  CameraOff,
  CheckCircle2,
  Lock,
  MapPin,
  QrCode,
  ScanLine,
  Unlock,
  XCircle,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import type { ScanLogEntry } from '../types';
import { formatDate, formatTime, formatTimestamp } from '../utils/helpers';
import { EventStatusBadge } from './ui/RoleBadge';

interface QRScannerViewProps {
  initialEventId?: string | null;
  onSelectEvent?: (eventId: string | null) => void;
}

export const QRScannerView: React.FC<QRScannerViewProps> = ({
  initialEventId,
  onSelectEvent,
}) => {
  const { state, currentUser, isManager, processQRScan, toggleEventVolunteerScan } = useArena();

  const orderedEvents = useMemo(() => {
    const base =
      isManager || !currentUser
        ? state.events
        : state.events.filter(
            (e) => e.status !== 'draft' && e.assignedVolunteerIds.includes(currentUser.id)
          );

    const list = base;

    const score = (e: (typeof list)[number]) => {
      if (e.status === 'live') return 0;
      if (e.volunteerScanEnabled) return 1;
      if (e.status === 'published') return 2;
      if (e.status === 'draft') return 3;
      if (e.status === 'completed') return 4;
      return 5;
    };

    return [...list].sort((a, b) => score(a) - score(b));
  }, [state.events, isManager, currentUser]);

  const [selectedEventId, setSelectedEventId] = useState<string>(initialEventId || '');

  useEffect(() => {
    setSelectedEventId(initialEventId || '');
  }, [initialEventId]);

  const chooseEvent = (id: string) => {
    setSelectedEventId(id);
    onSelectEvent?.(id || null);
  };
  const [manualCode, setManualCode] = useState('');
  const [lastResult, setLastResult] = useState<ScanLogEntry | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const selectedEvent = state.events.find((e) => e.id === selectedEventId) || null;
  const eventParticipants = useMemo(
    () => state.participants.filter((p) => p.eventId === selectedEventId),
    [state.participants, selectedEventId]
  );
  const pendingParticipants = eventParticipants.filter((p) => !p.checkedIn);
  const checkedCount = eventParticipants.filter((p) => p.checkedIn).length;

  const volunteerBlocked =
    !isManager &&
    (!currentUser?.canScanQR ||
      !selectedEvent?.volunteerScanEnabled ||
      !selectedEvent?.assignedVolunteerIds.includes(currentUser.id));

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleScanCode = (code: string) => {
    if (!selectedEventId || !code.trim()) return;
    const res = processQRScan(selectedEventId, code);
    setLastResult(res);
    setManualCode('');
  };

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is not available in this browser. Use manual ticket entry below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      // Use native BarcodeDetector if available
      const DetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
        };
      }).BarcodeDetector;

      if (DetectorCtor) {
        const detector = new DetectorCtor({ formats: ['qr_code'] });
        let lastScanned = '';
        let lastScannedAt = 0;

        const tick = async () => {
          if (!videoRef.current || !streamRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0) {
              const raw = codes[0].rawValue;
              const now = Date.now();
              if (raw && (raw !== lastScanned || now - lastScannedAt > 3000)) {
                lastScanned = raw;
                lastScannedAt = now;
                handleScanCode(raw);
              }
            }
          } catch {
            // Keep scanning
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setCameraError(
          'Live video started, though this browser does not support automatic BarcodeDetector QR decoding. Use manual code input or quick-test buttons.'
        );
      }
    } catch {
      setCameraError('Camera permission denied or no camera detected. Use manual ticket entry below.');
    }
  };

  const eventScanLogs = state.scanLogs.filter((l) => l.eventId === selectedEventId);

  // Step 1: Show Ongoing / Active Events first across all portals
  if (!selectedEvent) {
    const isOngoingEvent = (e: (typeof orderedEvents)[number]) =>
      e.status === 'live' || e.status === 'published' || e.volunteerScanEnabled;

    const ongoingEvents = orderedEvents.filter(isOngoingEvent);
    const otherEvents = orderedEvents.filter((e) => !isOngoingEvent(e));

    const renderEventCard = (evt: (typeof orderedEvents)[number]) => {
      const evtParts = state.participants.filter((p) => p.eventId === evt.id);
      const evtChecked = evtParts.filter((p) => p.checkedIn).length;
      const isVolunteerLocked =
        !isManager && (!currentUser?.canScanQR || !evt.volunteerScanEnabled);

      return (
        <button
          key={evt.id}
          type="button"
          onClick={() => {
            chooseEvent(evt.id);
            setLastResult(null);
          }}
          className="card-surface group flex flex-col justify-between p-5 text-left transition-all hover:border-brand-orange/60 hover:shadow-elevated"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <EventStatusBadge status={evt.status} />
                {evt.volunteerScanEnabled ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-amber-light px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink">
                    <Unlock className="h-3 w-3 text-brand-orange-ink" />
                    Scan On
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-canvas-subtle px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-subtle">
                    <Lock className="h-3 w-3" />
                    Scan Off
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium text-ink-subtle">
                {evt.eventType === 'college' ? 'College' : 'BacktoBase'}
              </span>
            </div>

            <h2 className="mt-3 font-display text-xl font-semibold text-ink group-hover:text-brand-orange-ink">
              {evt.name}
            </h2>

            <div className="mt-3 space-y-1 text-xs text-ink-secondary">
              <p className="flex items-center gap-2">
                <CalendarDays className="h-3.5 w-3.5 text-brand-orange-ink" />
                {formatDate(evt.date)} · {formatTime(evt.time)}
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                {evt.venue}, {evt.city}
              </p>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4">
            <span className="text-xs text-ink-subtle">
              <strong className="font-semibold text-ink">
                {evtChecked}/{evtParts.length}
              </strong>{' '}
              checked in
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-orange-ink">
              {isVolunteerLocked ? 'View Status' : 'Open & Scan QR'}
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </button>
      );
    };

    return (
      <div className="space-y-8">
        <header className="border-b border-border-subtle pb-4 sm:pb-5">
          <p className="label-kicker">Check-In Desk</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:mt-1.5 sm:text-3xl">
            QR Scanner
          </h1>
          <p className="mt-1 hidden text-sm text-ink-muted sm:block">
            Select an ongoing event below to open its QR check-in scanner.
          </p>
        </header>

        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="label-kicker text-brand-orange-ink">Active Right Now</p>
              <h2 className="mt-0.5 font-display text-xl font-semibold text-ink">
                Ongoing Events ({ongoingEvents.length})
              </h2>
            </div>
          </div>

          {ongoingEvents.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {ongoingEvents.map(renderEventCard)}
            </div>
          ) : (
            <div className="card-surface p-8 text-center text-sm text-ink-subtle">
              No ongoing events yet. Create an event and inform the team to start check-in scanning.
            </div>
          )}
        </section>

        {otherEvents.length > 0 && (
          <section className="space-y-3.5">
            <div>
              <p className="label-kicker">Draft &amp; Past</p>
              <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
                Saved Locally &amp; Completed ({otherEvents.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {otherEvents.map(renderEventCard)}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            chooseEvent('');
            setLastResult(null);
          }}
          className="btn-ghost -ml-2 text-xs font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          All Ongoing Events
        </button>
        <EventStatusBadge status={selectedEvent.status} />
      </div>

      <header className="flex flex-col gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-5">
        <div>
          <p className="label-kicker">Check-In Desk · {formatDate(selectedEvent.date)}</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:mt-1.5 sm:text-3xl">
            {selectedEvent.name}
          </h1>
          <p className="mt-1 hidden text-sm text-ink-muted sm:block">
            {selectedEvent.venue}, {selectedEvent.city} · Verify unique attendee QR passes in real time.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label className="label-kicker block mb-1" htmlFor="scanner-event-select">
            Switch Event
          </label>
          <select
            id="scanner-event-select"
            value={selectedEventId}
            onChange={(e) => {
              stopCamera();
              chooseEvent(e.target.value);
              setLastResult(null);
            }}
            className="input-field"
          >
            {orderedEvents.map((evt) => {
              const tag =
                evt.status === 'live'
                  ? 'LIVE'
                  : evt.volunteerScanEnabled
                    ? 'SCAN ON'
                    : evt.status.toUpperCase();
              return (
                <option key={evt.id} value={evt.id}>
                  {evt.name} ({formatDate(evt.date)}) · {tag}
                </option>
              );
            })}
          </select>
        </div>
      </header>

      {volunteerBlocked ? (
        <div className="card-surface flex flex-col items-center justify-center p-10 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-amber-light text-brand-orange-ink">
            <Lock className="h-6 w-6" />
          </span>
          <h2 className="mt-4 font-display text-xl font-semibold text-ink">
            QR Scan Access Locked
          </h2>
          <p className="mt-2 max-w-md text-sm text-ink-muted">
            {!currentUser?.canScanQR
              ? 'Your volunteer profile does not have QR scan permission enabled yet. Ask an Admin, Team Lead, or Co-Lead to enable it in Users & Access.'
              : !selectedEvent?.assignedVolunteerIds.includes(currentUser.id)
                ? `You are not assigned to "${selectedEvent?.name}". Ask an Admin or Team Lead to assign your account to this event.`
                : `QR scanning for "${selectedEvent?.name}" has not been enabled yet. An Admin, Team Lead, or Co-Lead must turn on Volunteer QR Access for this event.`}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Scanner Panel */}
          <section className="lg:col-span-7 space-y-4">
            {isManager && selectedEvent && !selectedEvent.volunteerScanEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-amber/40 bg-brand-amber-light/50 px-4 py-3 text-xs">
                <span className="text-ink-secondary">
                  Volunteer QR scanning is currently <strong>OFF</strong> for this event.
                </span>
                <button
                  type="button"
                  onClick={() => toggleEventVolunteerScan(selectedEvent.id)}
                  className="font-semibold text-brand-orange-ink hover:underline"
                >
                  Unlock for volunteers →
                </button>
              </div>
            )}

            {/* Camera viewport */}
            <div className="card-surface overflow-hidden">
              <div className="relative flex aspect-[16/10] w-full flex-col items-center justify-center bg-canvas-dark text-white">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                {!cameraActive && (
                  <div className="flex flex-col items-center px-6 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
                      <ScanLine className="h-8 w-8 text-brand-amber-light" />
                    </div>
                    <p className="mt-4 font-display text-lg font-semibold">
                      Ready to scan attendee passes
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-white/70">
                      Start your device camera for QR scanning, or enter a ticket code directly below.
                    </p>
                    <button
                      type="button"
                      onClick={startCamera}
                      className="btn-primary mt-5"
                    >
                      <Camera className="h-4 w-4" />
                      Start Camera
                    </button>
                  </div>
                )}

                {cameraActive && (
                  <>
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-44 w-44 rounded-2xl border-2 border-brand-amber-light/90 shadow-[0_0_0_9999px_rgba(17,18,21,0.35)]" />
                    </div>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-ink/80 px-3.5 py-2 text-xs font-semibold text-white hover:bg-ink"
                    >
                      <CameraOff className="h-3.5 w-3.5" />
                      Stop Camera
                    </button>
                  </>
                )}
              </div>

              {cameraError && (
                <div className="border-t border-border-subtle bg-brand-amber-light/40 px-4 py-2.5 text-xs text-ink-secondary">
                  {cameraError}
                </div>
              )}

              {/* Manual ticket entry */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleScanCode(manualCode);
                }}
                className="flex flex-col gap-2.5 border-t border-border-subtle p-4 sm:flex-row"
              >
                <div className="relative flex-1">
                  <QrCode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Enter ticket code (e.g. B2B-BFM-103C)"
                    className="input-field pl-9 font-mono uppercase"
                  />
                </div>
                <button type="submit" className="btn-teal shrink-0">
                  Verify Pass
                </button>
              </form>
            </div>

            {/* Instant verification feedback */}
            {lastResult && (
              <div
                role="status"
                className={`rounded-xl border p-4 flex items-start gap-3 ${
                  lastResult.result === 'verified'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : lastResult.result === 'duplicate'
                      ? 'border-brand-amber/40 bg-brand-amber-light/70 text-ink'
                      : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {lastResult.result === 'verified' ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                ) : lastResult.result === 'duplicate' ? (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange-ink" />
                ) : (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                )}
                <div>
                  <p className="font-display text-base font-semibold">
                    {lastResult.result === 'verified'
                      ? `Verified · ${lastResult.participantName}`
                      : lastResult.result === 'duplicate'
                        ? `Already Checked In · ${lastResult.participantName}`
                        : lastResult.result === 'revoked'
                          ? `Revoked Ticket · ${lastResult.participantName}`
                          : lastResult.result === 'connection_error'
                            ? 'Connection Error (Online-Only Check-In)'
                            : lastResult.result === 'wrong_event'
                              ? `Wrong Event Pass · ${lastResult.participantName}`
                              : 'Invalid QR Code'}
                  </p>
                  <p className="mt-0.5 text-xs opacity-85">
                    {lastResult.message} ({lastResult.ticketCode})
                  </p>
                </div>
              </div>
            )}

            {/* Quick demo simulate buttons */}
            {pendingParticipants.length > 0 && (
              <div className="card-surface p-4">
                <p className="label-kicker">Quick Test Scan (Pending Attendees)</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {pendingParticipants.slice(0, 6).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleScanCode(p.ticketCode)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-canvas-card px-3 py-1.5 text-xs font-medium text-ink hover:border-brand-orange hover:bg-brand-orange-soft hover:text-brand-orange-ink"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      {p.name}
                      {p.teamName && (
                        <span className="rounded bg-brand-teal-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand-teal">
                          {p.teamName}
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-ink-subtle">
                        {p.ticketCode}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right column: progress & live scan log */}
          <section className="lg:col-span-5 space-y-4">
            <div className="card-surface p-5">
              <p className="label-kicker">Live Tally</p>
              <p className="mt-2 font-display text-3xl font-semibold text-ink">
                {checkedCount}{' '}
                <span className="text-base font-normal text-ink-subtle">
                  / {eventParticipants.length}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-ink-subtle">
                {pendingParticipants.length} pending check-in
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-canvas-subtle">
                <div
                  className="h-full rounded-full bg-brand-orange transition-all"
                  style={{
                    width: `${
                      eventParticipants.length > 0
                        ? Math.round((checkedCount / eventParticipants.length) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="card-surface p-5">
              <p className="label-kicker">Scan History</p>
              <div className="mt-3 max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                {eventScanLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 border-b border-border-subtle pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">
                        {log.participantName || log.ticketCode}
                      </p>
                      <p className="truncate text-[11px] text-ink-subtle">
                        {log.ticketCode} · {log.scannedBy}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          log.result === 'verified'
                            ? 'bg-emerald-50 text-emerald-800'
                            : log.result === 'duplicate'
                              ? 'bg-brand-amber-light text-ink'
                              : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {log.result.replace('_', ' ')}
                      </span>
                      <p className="mt-0.5 text-[10px] text-ink-subtle">
                        {formatTimestamp(log.scannedAt)}
                      </p>
                    </div>
                  </div>
                ))}
                {eventScanLogs.length === 0 && (
                  <p className="text-xs text-ink-subtle">No scans logged for this event yet.</p>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
