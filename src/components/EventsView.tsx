import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  FileUp,
  Lock,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import type { ArenaEvent, EventStatus, EventType, Participant } from '../types';
import {
  downloadCSV,
  formatDate,
  formatTime,
  parseParticipantsCSV,
  validateParticipantImport,
  type ImportValidationResult,
} from '../utils/helpers';
import { EventStatusBadge } from './ui/RoleBadge';
import { QRCodeView } from './ui/QRCodeView';
import { ArenaIcon } from './ui/ArenaIcon';

interface EventsViewProps {
  initialEventId?: string | null;
  onSelectEvent?: (eventId: string | null) => void;
  onClearInitialEvent?: () => void;
  onOpenScanner: (eventId: string) => void;
}

const EMPTY_FORM = {
  name: '',
  eventType: 'backtobase' as EventType,
  collegeName: '',
  date: '',
  time: '17:00',
  timezone: 'Asia/Kolkata',
  venue: '',
  city: 'Hyderabad',
  category: 'Community Meetup',
  capacity: 100,
  description: '',
  notes: '',
};

export const EventsView: React.FC<EventsViewProps> = ({
  initialEventId,
  onSelectEvent,
  onClearInitialEvent,
  onOpenScanner,
}) => {
  const {
    state,
    currentUser,
    notice,
    isManager,
    createEvent,
    updateEvent,
    deleteEvent,
    setEventStatus,
    toggleEventVolunteerScan,
    addParticipant,
    addParticipantsBulk,
    deleteParticipant,
    deleteAllEventParticipants,
    processQRScan,
    revokeTicket,
    reissueTicket,
    sendMessage,
  } = useArena();

  const [selectedEventId, setSelectedEventId] = useState<string | null>(initialEventId || null);
  const [scanAccessError, setScanAccessError] = useState('');
  const [updatingScanAccess, setUpdatingScanAccess] = useState(false);

  useEffect(() => {
    setSelectedEventId(initialEventId || null);
    setScanAccessError('');
  }, [initialEventId]);

  const selectEvent = (id: string | null) => {
    setScanAccessError('');
    setSelectedEventId(id);
    onSelectEvent?.(id);
  };
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showInformConfirm, setShowInformConfirm] = useState(false);
  const [isSavingEvent, setIsSavingEvent] = useState(false);
  const [eventSaveFailed, setEventSaveFailed] = useState(false);
  const eventSaving = useRef(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [eventToDelete, setEventToDelete] = useState<ArenaEvent | null>(null);
  const [confirmDeleteAllParts, setConfirmDeleteAllParts] = useState(false);

  // Participant & import preview state
  const [participantSearch, setParticipantSearch] = useState('');
  const [showAddParticipant, setShowAddParticipant] = useState(false);
  const [pForm, setPForm] = useState({ name: '', email: '', mobile: '', linkedin: '', teamName: '' });
  const [uploadNotice, setUploadNotice] = useState<string>('');
  const [importPreview, setImportPreview] = useState<ImportValidationResult | null>(null);
  const [qrParticipant, setQrParticipant] = useState<Participant | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const volunteers = useMemo(
    () => state.users.filter((u) => u.role === 'volunteer'),
    [state.users]
  );

  const isPartner = currentUser?.role === 'partner';

  // Volunteers & Partners see only non-draft events they are assigned to
  const accessibleEvents = useMemo(() => {
    if (isManager || !currentUser) return state.events;
    if (isPartner) {
      return state.events.filter(
        (e) => e.status !== 'draft' && (currentUser.assignedEventIds || []).includes(e.id)
      );
    }
    return state.events.filter(
      (e) => e.status !== 'draft' && e.assignedVolunteerIds.includes(currentUser.id)
    );
  }, [state.events, isManager, isPartner, currentUser]);

  const selectedEvent = useMemo(
    () => accessibleEvents.find((e) => e.id === selectedEventId) || null,
    [accessibleEvents, selectedEventId]
  );

  const filteredEvents = useMemo(
    () =>
      accessibleEvents.filter((e) =>
        statusFilter === 'all' ? true : e.status === statusFilter
      ),
    [accessibleEvents, statusFilter]
  );

  const eventParticipants = useMemo(() => {
    if (!selectedEvent) return [];
    const forEvent = state.participants.filter((p) => p.eventId === selectedEvent.id);
    const q = participantSearch.trim().toLowerCase();
    if (!q) return forEvent;

    // Smart team search: if query matches a team name or any teammate, surface the whole team together
    const matchedTeams = new Set(
      forEvent
        .filter(
          (p) =>
            p.teamName &&
            (p.teamName.toLowerCase().includes(q) ||
              p.name.toLowerCase().includes(q) ||
              p.email.toLowerCase().includes(q) ||
              p.mobile.toLowerCase().includes(q) ||
              p.ticketCode.toLowerCase().includes(q))
        )
        .map((p) => p.teamName!.toLowerCase())
    );

    return forEvent.filter(
      (p) =>
        (p.teamName && matchedTeams.has(p.teamName.toLowerCase())) ||
        p.name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.mobile.toLowerCase().includes(q) ||
        p.ticketCode.toLowerCase().includes(q)
    );
  }, [state.participants, selectedEvent, participantSearch]);

  const isAdmin = currentUser?.role === 'admin';

  const openCreate = () => {
    if (!isAdmin) return;
    setEventSaveFailed(false);
    setEditingEventId(null);
    setForm(EMPTY_FORM);
    setShowCreateModal(true);
  };

  const openEdit = (evt: ArenaEvent) => {
    setEventSaveFailed(false);
    setEditingEventId(evt.id);
    setForm({
      name: evt.name,
      eventType: evt.eventType,
      collegeName: evt.collegeName || '',
      date: evt.date,
      time: evt.time,
      timezone: evt.timezone || 'Asia/Kolkata',
      venue: evt.venue,
      city: evt.city,
      category: evt.category,
      capacity: evt.capacity,
      description: evt.description,
      notes: evt.notes || '',
    });
    setShowCreateModal(true);
  };

  const [errors,setErrors] = useState<string[]>([]);
  const summary = errors.length > 0 && (
    <div role="alert" aria-live="assertive" tabIndex={-1} ref={node=>node?.focus()}
      className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
      {errors.map(error=><p key={error}>{error}</p>)}
    </div>
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: Clear form errors when the form or event changes.
  useEffect(()=>setErrors([]),[showCreateModal,showAddParticipant,selectedEventId]);

  const handleSaveClick = async () => {
    if (eventSaving.current) return;
    setEventSaveFailed(false);
    const problems = [];
    if (!form.name.trim()) problems.push('Enter an event name.');
    if (!form.date) problems.push('Select an event date.');
    if (!form.time) problems.push('Choose a start time.');
    if (!form.venue.trim()) problems.push('Enter the venue.');
    if (!Number.isInteger(form.capacity) || form.capacity < 1) problems.push('Capacity must be a positive whole number.');
    setErrors(problems);
    if (problems.length) return;
    if (editingEventId) {
      eventSaving.current = true;
      setIsSavingEvent(true);
      try {
        if (!await updateEvent(editingEventId, { ...form })) {
          setEventSaveFailed(true);
          return;
        }
        setShowCreateModal(false);
        setEditingEventId(null);
      } catch {
        setEventSaveFailed(true);
      } finally {
        eventSaving.current = false;
        setIsSavingEvent(false);
      }
    } else {
      setShowInformConfirm(true);
    }
  };

  const handleFinalizeCreate = async (informTeam: boolean) => {
    if (eventSaving.current || !form.name.trim() || !form.venue.trim() || !form.date) return;
    eventSaving.current = true;
    setIsSavingEvent(true);
    setEventSaveFailed(false);
    try {
      const created = await createEvent({
        ...form,
        status: informTeam ? 'published' : 'draft',
        volunteerScanEnabled: false,
        assignedVolunteerIds: informTeam ? volunteers.map((v) => v.id) : [],
        volunteerVisibleFields: { email: true, mobile: false, linkedin: true },
      });
      if (!created) {
        setEventSaveFailed(true);
        return;
      }
      if (informTeam) {
        let announced = false;
        try {
          announced = await sendMessage(
            'announcements',
            `New event "${created.name}" (${formatDate(created.date)} at ${created.venue}) is now ready. Team Lead, Co-Lead, and Volunteers can view details.`,
            true
          );
        } catch {
          announced = false;
        }
        setUploadNotice(announced
          ? `Saved "${created.name}" and informed Team Lead, Co-Lead, and Volunteers.`
          : `Saved "${created.name}", but the chat announcement could not be confirmed. Check Central Chat before retrying.`);
      } else {
        setUploadNotice(
          `Saved "${created.name}" as a draft. Visible to Admin, Team Lead, and Co-Lead only.`
        );
      }
      selectEvent(created.id);
      setShowInformConfirm(false);
      setShowCreateModal(false);
    } catch {
      setEventSaveFailed(true);
    } finally {
      eventSaving.current = false;
      setIsSavingEvent(false);
    }
  };

  const handleInformTeamFromDetail = async (evt: ArenaEvent) => {
    if (eventSaving.current) return;
    eventSaving.current = true;
    setIsSavingEvent(true);
    setScanAccessError('');
    try {
      const saved = await updateEvent(evt.id, {
        status: 'published',
        assignedVolunteerIds: evt.assignedVolunteerIds.length ? evt.assignedVolunteerIds : volunteers.map((v) => v.id),
      });
      if (!saved) {
        setScanAccessError('Could not publish the event. Check the workspace and retry.');
        return;
      }
      const announced = await sendMessage(
        'announcements',
        `Event "${evt.name}" (${formatDate(evt.date)} at ${evt.venue}) is now open to the team and volunteers.`,
        true
      );
      setUploadNotice(announced
        ? `Informed team & volunteers about "${evt.name}".`
        : `Published "${evt.name}", but the chat announcement could not be confirmed. Check Central Chat.`);
    } catch {
      setScanAccessError('Could not confirm the update. Check the workspace before retrying.');
    } finally {
      eventSaving.current = false;
      setIsSavingEvent(false);
    }
  };

  const handleStatusChange = (evtId: string, nextStatus: EventStatus) => {
    setEventStatus(evtId, nextStatus);
  };

  const [saving, setSaving] = useState(false);
  async function runTicket(action: () => Promise<unknown>) {
    if (saving) return false;
    setSaving(true);
    try { await action(); return true; }
    catch (error) { const message=error instanceof Error ? error.message : 'Ticket update failed.'; if (showAddParticipant) setErrors([message]); else window.alert(message); return false; }
    finally { setSaving(false); }
  }

  const handleAddParticipant = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedEvent) return;
    const existing = state.participants.filter(p=>p.eventId===selectedEvent.id);
    const validation = validateParticipantImport([pForm],existing);
    const problems = [...validation.rejected,...validation.duplicates].map(row=>row.reason);
    if (!e.currentTarget.querySelector<HTMLInputElement>('input[type=url]')?.validity.valid)
      problems.push('Enter a complete LinkedIn URL including https://.');
    setErrors(problems);
    if (problems.length) return;
    if (!await runTicket(()=>addParticipant(selectedEvent.id, pForm))) return;
    setPForm({ name: '', email: '', mobile: '', linkedin: '', teamName: '' });
    setShowAddParticipant(false);
    setUploadNotice(`Added ${pForm.name.trim()} with an opaque unique QR pass.`);
  };

  const handleCSVUpload = (file: File) => {
    if (!selectedEvent) return;
    setImportPreview(null);
    setUploadNotice('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      let rows: ReturnType<typeof parseParticipantsCSV>;
      try {
        rows = parseParticipantsCSV(text);
      } catch (error) {
        setUploadNotice(error instanceof Error ? error.message : 'Could not read the CSV file.');
        return;
      }
      if (rows.length === 0) {
        setUploadNotice('No valid participant rows found in the uploaded CSV file.');
        return;
      }
      const existing = state.participants.filter((p) => p.eventId === selectedEvent.id);
      const validation = validateParticipantImport(rows, existing);
      setImportPreview(validation);
    };
    reader.onerror = () => setUploadNotice('Could not read the CSV file.');
    reader.readAsText(file);
  };

  const handleCommitImport = () => {
    if (!selectedEvent || !importPreview) return;
    void runTicket(async () => {
    const res = await addParticipantsBulk(selectedEvent.id, importPreview.valid);
    setUploadNotice(
      `Imported ${res.added} participant${res.added === 1 ? '' : 's'} with unique QR codes` +
        (importPreview.duplicates.length > 0
          ? ` · ${importPreview.duplicates.length} duplicate${importPreview.duplicates.length === 1 ? '' : 's'} skipped`
          : '') +
        (importPreview.rejected.length > 0
          ? ` · ${importPreview.rejected.length} invalid row${importPreview.rejected.length === 1 ? '' : 's'} rejected.`
          : '.')
    );
    setImportPreview(null);
    });
  };

  const handleDownloadSampleCSV = () => {
    downloadCSV(
      'b2b-arena-sample-participants.csv',
      ['Team Name', 'Name', 'Email', 'Mobile Number', 'LinkedIn Link'],
      [
        ['Team Phoenix', 'Ishaan Mehta', 'ishaan.mehta@example.com', '+91 98111 22334', 'https://linkedin.com/in/ishaan-mehta'],
        ['', 'Divya Krishnan', 'divya.k@example.com', '+91 98222 33445', 'https://linkedin.com/in/divya-krishnan'],
        ['Team Orion', 'Bad Row Example', 'not-an-email', '+91 90000 00000', ''],
      ]
    );
  };

  const handleDownloadRejectedCSV = () => {
    if (!importPreview || importPreview.rejected.length === 0) return;
    downloadCSV(
      'b2b-arena-rejected-rows.csv',
      ['Row', 'Name', 'Email', 'Mobile', 'Reason'],
      importPreview.rejected.map((r) => [
        String(r.rowNumber),
        r.name,
        r.email,
        r.mobile,
        r.reason,
      ])
    );
  };

  const toggleVolunteerAssignment = (evt: ArenaEvent, volunteerId: string) => {
    const exists = evt.assignedVolunteerIds.includes(volunteerId);
    const next = exists
      ? evt.assignedVolunteerIds.filter((id) => id !== volunteerId)
      : [...evt.assignedVolunteerIds, volunteerId];
    updateEvent(evt.id, { assignedVolunteerIds: next });
  };

  const toggleVisibleField = (
    evt: ArenaEvent,
    field: keyof ArenaEvent['volunteerVisibleFields']
  ) => {
    updateEvent(evt.id, {
      volunteerVisibleFields: {
        ...evt.volunteerVisibleFields,
        [field]: !evt.volunteerVisibleFields[field],
      },
    });
  };

  const togglePartnerVisibleField = (
    evt: ArenaEvent,
    field: keyof ArenaEvent['volunteerVisibleFields']
  ) => {
    const cur = evt.partnerVisibleFields || { email: false, mobile: false, linkedin: true };
    updateEvent(evt.id, {
      partnerVisibleFields: {
        ...cur,
        [field]: !cur[field],
      },
    });
  };

  const handleConfirmDeleteEvent = async () => {
    if (!eventToDelete) return;
    const deletedName = eventToDelete.name;
    if (!await runTicket(()=>deleteEvent(eventToDelete.id))) return;
    if (selectedEventId === eventToDelete.id) {
      setSelectedEventId(null);
      onClearInitialEvent?.();
    }
    setEventToDelete(null);
    setUploadNotice(`Deleted event "${deletedName}" and its registrations.`);
  };

  const deleteModal = eventToDelete ? (
    <dialog ref={node=>{ if(node && !node.open) node.showModal(); }}
          onCancel={()=>setEventToDelete(null)} className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none items-center justify-center bg-ink/45 p-3"
      aria-modal="true"
      aria-label={`Delete ${eventToDelete.name}`}
    >
      <div className="card-surface w-full max-w-md p-6 shadow-elevated space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-700">
              <Trash2 className="h-5 w-5" />
            </span>
            <div>
              <p className="label-kicker text-red-700">Confirm Deletion</p>
              <h2 className="mt-0.5 font-display text-xl font-semibold text-ink">
                Delete Event?
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEventToDelete(null)}
            className="rounded-lg p-1.5 text-ink-subtle hover:bg-canvas-subtle"
            aria-label="Close event dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-ink-muted">
          This will permanently remove <strong className="text-ink">{eventToDelete.name}</strong> and its
          registrations, passes, templates, tasks, and event chat.
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border-subtle pt-4">
          <button
            type="button"
            onClick={() => setEventToDelete(null)}
            className="btn-ghost text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmDeleteEvent}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Event
          </button>
        </div>
      </div>
    </dialog>
  ) : null;

  // Keep the shared dialogs mounted alongside either event view.
  const renderSelectedEvent = () => {
    if (!selectedEvent) return null;
    const allForEvent = state.participants.filter((p) => p.eventId === selectedEvent.id);
    const checkedCount = allForEvent.filter((p) => p.checkedIn).length;
    const pct = allForEvent.length > 0 ? Math.round((checkedCount / allForEvent.length) * 100) : 0;

    // Respect volunteer & partner field visibility configuration
    const partnerFields = selectedEvent.partnerVisibleFields || {
      email: false,
      mobile: false,
      linkedin: true,
    };
    const showEmail = isManager
      ? true
      : isPartner
        ? partnerFields.email
        : selectedEvent.volunteerVisibleFields.email;
    const showMobile = isManager
      ? true
      : isPartner
        ? partnerFields.mobile
        : selectedEvent.volunteerVisibleFields.mobile;
    const showLinkedin = isManager
      ? true
      : isPartner
        ? partnerFields.linkedin
        : selectedEvent.volunteerVisibleFields.linkedin;

    // Refresh qrParticipant snapshot if ticket was reissued/revoked
    const activeQrParticipant = qrParticipant
      ? state.participants.find((p) => p.id === qrParticipant.id) || qrParticipant
      : null;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedEventId(null);
              setScanAccessError('');
              setUploadNotice('');
              onClearInitialEvent?.();
            }}
            className="btn-ghost -ml-2 text-xs font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            All Events
          </button>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {!isPartner && (
              <button
                type="button"
                onClick={() => onOpenScanner(selectedEvent.id)}
                className="btn-primary min-h-11 text-xs"
              >
                <QrCode className="h-3.5 w-3.5" />
                Open QR Scanner
              </button>
            )}
            {isManager && (
              <>
                <button
                  type="button"
                  onClick={() => openEdit(selectedEvent)}
                  className="btn-secondary min-h-11 text-xs"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  aria-label="Volunteer QR access"
                  aria-pressed={selectedEvent.volunteerScanEnabled}
                  disabled={updatingScanAccess}
                  onClick={async () => {
                    setScanAccessError('');
                    setUpdatingScanAccess(true);
                    try {
                      await toggleEventVolunteerScan(selectedEvent.id);
                    } catch (error) {
                      setScanAccessError(error instanceof Error ? error.message : 'Could not update volunteer QR access.');
                    } finally {
                      setUpdatingScanAccess(false);
                    }
                  }}
                  className="btn-secondary min-h-11 text-xs"
                >
                  {selectedEvent.volunteerScanEnabled ? (
                    <Unlock className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  Volunteer QR: {selectedEvent.volunteerScanEnabled ? 'On' : 'Off'}
                </button>
                {isAdmin && <div className="w-full border-t border-border-subtle pt-2 sm:w-auto sm:border-0 sm:pt-0">
                  <button
                    type="button"
                    onClick={() => setEventToDelete(selectedEvent)}
                    className="event-delete inline-flex items-center gap-1.5 rounded-full text-xs font-semibold"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Event
                  </button>
                </div>}
              </>
            )}
          </div>
        </div>

        {scanAccessError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{scanAccessError}</p>}

        {/* Event summary card */}
        <section className="card-surface p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <EventStatusBadge status={selectedEvent.status} />
                <span className="rounded-full bg-brand-teal-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-teal">
                  {selectedEvent.eventType === 'college'
                    ? `College · ${selectedEvent.collegeName || 'Partner Campus'}`
                    : 'BacktoBase Event'}
                </span>
                <span className="rounded-full bg-canvas-subtle px-2.5 py-0.5 text-[11px] font-medium text-ink-muted">
                  {selectedEvent.category}
                </span>
              </div>
              <h1 className="mt-3 font-display text-2xl font-semibold text-ink sm:text-3xl">
                {selectedEvent.name}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {selectedEvent.description}
              </p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-brand-orange-ink" />
                  {formatDate(selectedEvent.date)} · {formatTime(selectedEvent.time)} ({selectedEvent.timezone})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                  {selectedEvent.venue}, {selectedEvent.city}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-ink-subtle" />
                  Capacity {selectedEvent.capacity}
                </span>
              </div>
              {isManager && selectedEvent.notes && (
                <p className="mt-4 rounded-lg border border-border-subtle bg-canvas-subtle px-3.5 py-2.5 text-xs text-ink-muted">
                  <strong className="font-semibold text-ink">Ops note:</strong> {selectedEvent.notes}
                </p>
              )}
            </div>

            <div className="w-full shrink-0 rounded-xl border border-border-subtle bg-canvas-subtle/60 p-4 lg:w-64">
              <p className="label-kicker">Check-in Progress</p>
              <p className="mt-2 font-display text-3xl font-semibold text-ink">
                {checkedCount}{' '}
                <span className="text-base font-normal text-ink-subtle">
                  / {allForEvent.length}
                </span>
              </p>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="progress-fill h-full w-full origin-left rounded-full bg-brand-orange"
                  style={{ transform: `scaleX(${pct / 100})` }}
                />
              </div>
              <p className="mt-2 text-xs text-ink-subtle">{pct}% checked in</p>

              {isManager && (
                <div className="mt-4 border-t border-border-subtle pt-3 space-y-2.5">
                  {selectedEvent.status === 'draft' ? (
                    <>
                      <p className="text-[11px] leading-relaxed text-ink-muted">
                        Draft — visible to <strong>Admin, Team Lead &amp; Co-Lead</strong> only. Hidden from Volunteers until you inform the team.
                      </p>
                      <button
                        type="button"
                        disabled={isSavingEvent}
                        onClick={() => handleInformTeamFromDetail(selectedEvent)}
                        className="btn-primary w-full py-2 text-xs"
                      >
                        Confirm &amp; Inform Team
                      </button>
                    </>
                  ) : (
                    <>
                      <label className="label-kicker block" htmlFor="event-status-sel">
                        Event Status
                      </label>
                      <select
                        id="event-status-sel"
                        value={selectedEvent.status}
                        onChange={(e) =>
                          handleStatusChange(selectedEvent.id, e.target.value as EventStatus)
                        }
                        className="input-field py-2 text-xs"
                      >
                        <option value="published">Team Informed (Active)</option>
                        <option value="draft">Draft (Leads only)</option>
                        <option value="completed">Completed</option>
                        <option value="archived">Archived</option>
                      </select>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Per-event Volunteer Assignment & Field Privacy (Manager only) */}
          {isManager && (
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-border-subtle pt-5 md:grid-cols-2">
              <div>
                <p className="label-kicker mb-2">Assigned Volunteers</p>
                <div className="flex flex-wrap gap-2">
                  {volunteers.map((v) => {
                    const assigned = selectedEvent.assignedVolunteerIds.includes(v.id);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => toggleVolunteerAssignment(selectedEvent, v.id)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          assigned
                            ? 'border-brand-teal bg-brand-teal-soft text-brand-teal'
                            : 'border-border-subtle bg-canvas-card text-ink-subtle hover:text-ink'
                        }`}
                      >
                        {assigned ? '✓ ' : '+ '}
                        {v.name}
                      </button>
                    );
                  })}
                  {volunteers.length === 0 && (
                    <span className="text-xs text-ink-subtle">No volunteer accounts yet.</span>
                  )}
                </div>
              </div>
              <div>
                <p className="label-kicker mb-2">Volunteer Visible Fields</p>
                <div className="flex flex-wrap gap-2">
                  {(['email', 'mobile', 'linkedin'] as const).map((field) => {
                    const on = selectedEvent.volunteerVisibleFields[field];
                    return (
                      <button
                        key={field}
                        type="button"
                        onClick={() => toggleVisibleField(selectedEvent, field)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                          on
                            ? 'border-canvas-dark bg-canvas-dark text-white'
                            : 'border-border-subtle bg-canvas-card text-ink-subtle hover:text-ink'
                        }`}
                      >
                        {on ? 'Shown: ' : 'Hidden: '}
                        {field}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="md:col-span-2 border-t border-border-subtle pt-4">
                <p className="label-kicker mb-2">External Partner Visible Fields</p>
                <div className="flex flex-wrap gap-2">
                  {(['email', 'mobile', 'linkedin'] as const).map((field) => {
                    const partnerCur = selectedEvent.partnerVisibleFields || {
                      email: false,
                      mobile: false,
                      linkedin: true,
                    };
                    const on = partnerCur[field];
                    return (
                      <button
                        key={field}
                        type="button"
                        onClick={() => togglePartnerVisibleField(selectedEvent, field)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                          on
                            ? 'border-brand-teal bg-brand-teal text-white'
                            : 'border-border-subtle bg-canvas-card text-ink-subtle hover:text-ink'
                        }`}
                      >
                        {on ? 'Shown: ' : 'Hidden: '}
                        {field}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Participants Toolbar */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <p className="label-kicker">Event Registration Snapshot & QR Passes</p>
              <h2 className="mt-0.5 font-display text-xl font-semibold text-ink">
                Participants ({allForEvent.length})
              </h2>
            </div>

            {isManager && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSampleCSV}
                  className="btn-ghost border border-border-subtle py-2 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Sample CSV
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleCSVUpload(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary py-2 text-xs"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Import CSV (Preview)
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddParticipant((v) => !v)}
                  className="btn-primary py-2 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Participant
                </button>
                {allForEvent.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAllParts(true)}
                    className="btn-danger text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete All
                  </button>
                )}
              </div>
            )}
          </div>

          {uploadNotice && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-brand-teal/25 bg-brand-teal-soft px-4 py-3 text-xs font-medium text-canvas-dark">
              <span>{uploadNotice}</span>
              <button type="button" onClick={() => setUploadNotice('')} aria-label="Dismiss">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Add Participant inline form */}
          {isManager && showAddParticipant && (
            <form noValidate onSubmit={handleAddParticipant} className="card-surface p-4 space-y-3">
              <p className="font-display text-sm font-semibold text-ink">
                Add Participant to {selectedEvent.name}
              </p>
              {summary}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <label className="grid gap-1 text-sm font-medium">Team name (optional)
                <input
                  type="text"
                  autoComplete="organization"
                  value={pForm.teamName}
                  onChange={(e) => setPForm({ ...pForm, teamName: e.target.value })}
                  className="input-field"
                /></label>
                <label className="grid gap-1 text-sm font-medium">Full name *
                <input
                  type="text"
                  autoComplete="name"
                  value={pForm.name}
                  onChange={(e) => setPForm({ ...pForm, name: e.target.value })}
                  className="input-field"
                  required
                /></label>
                <label className="grid gap-1 text-sm font-medium">Email address *
                <input
                  type="email"
                  autoComplete="email"
                  value={pForm.email}
                  onChange={(e) => setPForm({ ...pForm, email: e.target.value })}
                  className="input-field"
                  required
                /></label>
                <label className="grid gap-1 text-sm font-medium">Mobile number
                <input
                  type="tel"
                  autoComplete="tel"
                  value={pForm.mobile}
                  onChange={(e) => setPForm({ ...pForm, mobile: e.target.value })}
                  className="input-field"
                /></label>
                <label className="grid gap-1 text-sm font-medium">LinkedIn URL
                <input
                  type="url"
                  autoComplete="url"
                  value={pForm.linkedin}
                  onChange={(e) => setPForm({ ...pForm, linkedin: e.target.value })}
                  className="input-field"
                /></label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddParticipant(false)}
                  className="btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button disabled={saving} type="submit" className="btn-primary py-2 text-xs">
                  {saving ? 'Creating pass…' : 'Save & generate QR'}
                </button>
              </div>
            </form>
          )}

          {/* Search */}
          <label htmlFor="participant-search" className="block text-sm font-medium">Find a participant</label>
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              id="participant-search" value={participantSearch}
              onChange={(e) => setParticipantSearch(e.target.value)}
              placeholder="Search team, name, contact, or ticket ID…"
              className="input-field pl-9"
            />
          </div>

          {/* Mobile Participant Cards */}
          <div className="space-y-2.5 xl:hidden">
            {eventParticipants.map((p) => {
              const isRevoked = p.ticketStatus === 'revoked';
              return (
                <div key={`mob-${p.id}`} className="card-surface p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
                        {p.teamName && (
                          <span className="rounded-full bg-brand-teal-soft px-2 py-0.5 text-[10px] font-semibold text-brand-teal">
                            {p.teamName}
                          </span>
                        )}
                      </div>
                      {showEmail && (
                        <p className="truncate text-xs text-ink-secondary">{p.email}</p>
                      )}
                      {showMobile && p.mobile && (
                        <p className="font-mono text-[11px] text-ink-subtle">{p.mobile}</p>
                      )}
                    </div>
                    {isRevoked ? (
                      <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-0.5 text-[10px] font-semibold text-red-700">
                        Revoked
                      </span>
                    ) : p.checkedIn ? (
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                        Checked In
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-canvas-subtle px-2.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                        Pending
                      </span>
                    )}
                  </div>

                  {!isPartner && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5">
                      <button
                        type="button"
                        onClick={() => setQrParticipant(p)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas-card px-2.5 py-1.5 font-mono text-xs font-semibold text-ink"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {p.ticketCode.length > 16 ? p.ticketCode.slice(0, 8) + '…' : p.ticketCode}
                      </button>
                      <div className="flex items-center gap-1.5">
                        {isManager && (
                          <>
                            <button
                              type="button"
                              disabled={saving || p.checkedIn || !p.ticketToken || p.ticketStatus === "revoked"} onClick={() => runTicket(async()=>{ const result = await processQRScan(p.eventId,p.ticketToken!); setUploadNotice(result.ticketCode+" "+result.message); })}
                              className="btn-secondary min-h-[36px] px-3 py-1 text-xs"
                            >
                              {p.checkedIn ? 'Checked in' : 'Check in'}
                            </button>
                            <button
                              type="button"
                              disabled={saving} onClick={() => runTicket(()=>deleteParticipant(p.id))}
                              className="btn-icon hover:bg-red-50 hover:text-red-700"
                              aria-label={`Remove ${p.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {eventParticipants.length === 0 && (
              <div className="card-surface p-8 text-center text-sm text-ink-subtle">
                No participants found.
              </div>
            )}
          </div>

          {/* Desktop Participants table */}
          <div className="hidden xl:block card-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-canvas-subtle/70">
                  <tr>
                    <th className="label-kicker px-3.5 py-3">Name</th>
                    {(showEmail || showMobile) && <th className="label-kicker px-3.5 py-3">Contact</th>}
                    {showLinkedin && <th className="label-kicker px-3.5 py-3">LinkedIn</th>}
                    {!isPartner && <th className="label-kicker px-3.5 py-3">Ticket QR</th>}
                    <th className="label-kicker px-3.5 py-3">Status</th>
                    {!isPartner && <th className="label-kicker px-3.5 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {eventParticipants.map((p) => {
                    const isRevoked = p.ticketStatus === 'revoked';
                    return (
                      <tr key={p.id} className="hover:bg-canvas-subtle/40 transition-colors">
                        <td className="px-3.5 py-3 max-w-[220px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-ink truncate max-w-[200px]" title={p.name}>
                              {p.name}
                            </p>
                            {p.teamName && (
                              <span className="rounded-full bg-brand-teal-soft px-2 py-0.5 text-[10px] font-semibold text-brand-teal">
                                {p.teamName}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-ink-subtle truncate">Added by {p.addedBy}</p>
                        </td>
                        {(showEmail || showMobile) && (
                          <td className="px-3.5 py-3 max-w-[210px]">
                            {showEmail && (
                              <p className="text-xs text-ink-secondary truncate" title={p.email}>
                                {p.email}
                              </p>
                            )}
                            {showMobile && (
                              <p className="text-[11px] text-ink-subtle font-mono whitespace-nowrap">
                                {p.mobile || '—'}
                              </p>
                            )}
                          </td>
                        )}
                        {showLinkedin && (
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {p.linkedin ? (
                              <a
                                href={p.linkedin}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-brand-teal hover:underline"
                              >
                                Profile <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span className="text-xs text-ink-subtle">—</span>
                            )}
                          </td>
                        )}
                        {!isPartner && (
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setQrParticipant(p)}
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold ${
                                isRevoked
                                  ? 'border-red-200 bg-red-50 text-red-700 line-through'
                                  : 'border-border-subtle bg-canvas-card text-ink hover:border-brand-orange hover:text-brand-orange-ink'
                              }`}
                            >
                              <QrCode className="h-3.5 w-3.5 shrink-0" />
                              {p.ticketCode.length > 16 ? p.ticketCode.slice(0, 8) + '…' : p.ticketCode}
                              {p.ticketVersion > 1 && (
                                <span className="rounded bg-canvas-subtle px-1 text-[9px] text-ink-subtle no-underline">
                                  v{p.ticketVersion}
                                </span>
                              )}
                            </button>
                          </td>
                        )}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {isRevoked ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                              <Ban className="h-3 w-3 shrink-0" />
                              Revoked
                            </span>
                          ) : p.checkedIn ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              Checked In
                            </span>
                          ) : (
                            <span className="inline-flex items-center whitespace-nowrap rounded-full bg-canvas-subtle px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                              Pending
                            </span>
                          )}
                        </td>
                        {!isPartner && (
                          <td className="px-4 py-3.5 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {isManager && (
                                <>
                                  <button
                                    type="button"
                                    disabled={saving || p.checkedIn || !p.ticketToken || p.ticketStatus === "revoked"} onClick={() => runTicket(async()=>{ const result = await processQRScan(p.eventId,p.ticketToken!); setUploadNotice(result.ticketCode+" "+result.message); })}
                                    className="whitespace-nowrap rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:bg-canvas-subtle"
                                  >
                                    {p.checkedIn ? 'Checked in' : 'Check in'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={saving} onClick={() => runTicket(()=>deleteParticipant(p.id))}
                                    className="rounded-lg p-1.5 text-ink-subtle hover:bg-red-50 hover:text-red-700"
                                    aria-label={`Remove ${p.name}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              {!isManager && (
                                <button
                                  type="button"
                                  onClick={() => setQrParticipant(p)}
                                  className="whitespace-nowrap rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:bg-canvas-subtle"
                                >
                                  View Pass
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {eventParticipants.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-ink-subtle">
                        No participants found. {isManager && 'Import a CSV or add participants manually to generate QR passes.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* CSV Import Preview & Validation Modal */}
        {importPreview && (
          <dialog ref={node=>{ if(node && !node.open) node.showModal(); }}
          onCancel={()=>setImportPreview(null)} className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none items-center justify-center bg-ink/45 p-3"
            aria-modal="true"
            aria-label="CSV Import Preview"
          >
            <div className="card-surface max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 shadow-elevated space-y-5">
              <div className="flex items-start justify-between border-b border-border-subtle pb-4">
                <div>
                  <p className="label-kicker">Import Validation & Preview</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-ink">
                    Review CSV Before Importing
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setImportPreview(null)}
                  className="rounded-lg p-1.5 text-ink-subtle hover:bg-canvas-subtle"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="font-display text-2xl font-semibold text-emerald-900">
                    {importPreview.valid.length}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-800">Valid New</p>
                </div>
                <div className="rounded-xl border border-brand-amber/40 bg-brand-amber-light/60 p-3">
                  <p className="font-display text-2xl font-semibold text-ink">
                    {importPreview.duplicates.length}
                  </p>
                  <p className="text-[11px] font-semibold text-ink-secondary">Duplicates Skipped</p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                  <p className="font-display text-2xl font-semibold text-red-900">
                    {importPreview.rejected.length}
                  </p>
                  <p className="text-[11px] font-semibold text-red-800">Rejected Rows</p>
                </div>
              </div>

              {importPreview.rejected.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-red-900">
                      <AlertTriangle className="h-4 w-4" />
                      Rejected Rows Report
                    </p>
                    <button
                      type="button"
                      onClick={handleDownloadRejectedCSV}
                      className="text-xs font-semibold text-red-800 underline"
                    >
                      Download report CSV
                    </button>
                  </div>
                  <div className="max-h-32 space-y-1 overflow-y-auto text-xs text-red-900">
                    {importPreview.rejected.map((r) => (
                      <p key={`rej-${r.rowNumber}`}>
                        Row {r.rowNumber}: <strong>{r.name || '(blank)'}</strong> ({r.email || 'no email'}) — {r.reason}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {importPreview.duplicates.length > 0 && (
                <div className="rounded-xl border border-brand-amber/40 bg-brand-amber-light/40 p-3.5 text-xs text-ink-secondary">
                  <p className="font-semibold text-ink mb-1">Duplicates (will be skipped safely)</p>
                  <div className="max-h-24 space-y-0.5 overflow-y-auto">
                    {importPreview.duplicates.map((d) => (
                      <p key={`dup-${d.rowNumber}`}>
                        Row {d.rowNumber}: {d.name} ({d.email}) — {d.reason}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border-subtle pt-4">
                <button
                  type="button"
                  onClick={() => setImportPreview(null)}
                  className="btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving || importPreview.valid.length === 0}
                  onClick={handleCommitImport}
                  className="btn-primary text-xs"
                >
                  {saving ? 'Creating passes…' : `Import ${importPreview.valid.length} valid rows`}
                </button>
              </div>
            </div>
          </dialog>
        )}

        {/* QR Pass Modal with Revoke / Reissue */}
        {activeQrParticipant && (
          <dialog ref={node=>{ if(node && !node.open) node.showModal(); }}
          onCancel={()=>setQrParticipant(null)} className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none items-center justify-center bg-ink/45 p-3"
            aria-modal="true"
            aria-label={`QR Pass for ${activeQrParticipant.name}`}
          >
            <div className="card-surface w-full max-w-sm p-6 text-center shadow-elevated">
              <div className="flex items-start justify-between">
                <div className="text-left">
                  <p className="label-kicker">
                    B2B ARENA · Pass v{activeQrParticipant.ticketVersion}
                  </p>
                  <h3 className="mt-1 font-display text-xl font-semibold text-ink">
                    {activeQrParticipant.name}
                  </h3>
                  <p className="text-xs text-ink-subtle">{selectedEvent.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setQrParticipant(null)}
                  className="rounded-lg p-1 text-ink-subtle hover:bg-canvas-subtle"
                  aria-label="Close"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <div className="mt-5 flex justify-center">
                {activeQrParticipant.ticketToken && activeQrParticipant.ticketStatus === 'active' ? <QRCodeView
                  key={activeQrParticipant.ticketToken}
                  value={activeQrParticipant.ticketToken}
                  size={260}
                  downloadName={
                    activeQrParticipant.ticketStatus === 'active'
                      ? `${activeQrParticipant.name.replace(/\s+/g, '-')}-${activeQrParticipant.ticketCode}`
                      : undefined
                  }
                /> : <p role="status">{activeQrParticipant.ticketStatus === 'revoked' ? 'Pass cancelled' : 'Unsigned pass. Ask an organizer to reissue.'}</p>}
              </div>

              <p
                className={`mt-3 break-all font-mono text-sm font-bold tracking-wider ${
                  activeQrParticipant.ticketStatus === 'revoked'
                    ? 'text-red-700 line-through'
                    : 'text-brand-orange-ink'
                }`}
              >
                {activeQrParticipant.ticketCode}
              </p>
              <p className="mt-1 text-[11px] text-ink-subtle">
                Opaque ticket token · No personal data embedded
              </p>

              {isManager && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t border-border-subtle pt-4">
                  {activeQrParticipant.ticketStatus === 'active' && (
                    <button
                      type="button"
                      disabled={saving} onClick={() => runTicket(()=>revokeTicket(activeQrParticipant.id))}
                      className="btn-ghost border border-red-200 py-1.5 text-xs text-red-700 hover:bg-red-50"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Revoke
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving} onClick={() => runTicket(()=>reissueTicket(activeQrParticipant.id))}
                    className="btn-secondary py-1.5 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reissue New QR
                  </button>
                </div>
              )}
            </div>
          </dialog>
        )}

        {confirmDeleteAllParts && (
          <dialog ref={node=>{ if(node && !node.open) node.showModal(); }}
          onCancel={()=>setConfirmDeleteAllParts(false)} className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none items-center justify-center bg-ink/45 p-3"
            aria-modal="true"
            aria-label="Delete all participants"
          >
            <div className="card-surface w-full max-w-md p-6 shadow-elevated space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-700">
                    <Trash2 className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="label-kicker text-red-700">Confirm Deletion</p>
                    <h2 className="mt-0.5 font-display text-xl font-semibold text-ink">
                      Delete All Participants?
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAllParts(false)}
                  className="rounded-lg p-1.5 text-ink-subtle hover:bg-canvas-subtle"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="text-sm leading-relaxed text-ink-muted">
                This will remove all{' '}
                <strong className="text-ink">{allForEvent.length}</strong> participant(s) and their
                QR passes from <strong className="text-ink">{selectedEvent.name}</strong>.
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border-subtle pt-4">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAllParts(false)}
                  className="btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const count = allForEvent.length;
                    if (!await runTicket(()=>deleteAllEventParticipants(selectedEvent.id))) return;
                    setConfirmDeleteAllParts(false);
                    setUploadNotice(`Deleted all ${count} participant(s) from "${selectedEvent.name}".`);
                  }}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete All ({allForEvent.length})
                </button>
              </div>
            </div>
          </dialog>
        )}
      </div>
    );
  };

  return (
    <>
      {selectedEvent ? renderSelectedEvent() : (
    <div className="event-directory space-y-6">
      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="label-kicker">Event Directory</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:mt-1.5 sm:text-3xl">
            Events
          </h1>
          <p className="mt-1 hidden text-sm text-ink-muted sm:block">
            {isManager
              ? 'Manage BacktoBase and college events.'
              : 'Showing events assigned to you.'}
          </p>
        </div>

        {isAdmin && (
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="h-4 w-4" />
            Create Event
          </button>
        )}
      </header>

      {/* Filter pills */}
      <div className="flex flex-wrap items-center gap-2 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {(['all', 'live', 'published', 'draft', 'completed', 'archived'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === statusFilter} onClick={() => setStatusFilter(s)}
            className={`min-h-11 shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
              statusFilter === s
                ? 'bg-canvas-dark text-white'
                : 'border border-border-subtle bg-canvas-card text-ink-muted hover:border-border-strong hover:text-ink'
            }`}
          >
            {s === 'all'
              ? `All (${accessibleEvents.length})`
              : s === 'published'
                ? 'Team Informed'
                : s === 'draft'
                  ? 'Draft'
                  : s}
          </button>
        ))}
      </div>

      {/* Event Cards */}
      <div className="event-grid grid grid-cols-1 gap-4">
        {filteredEvents.map((evt) => {
          const evtParts = state.participants.filter((p) => p.eventId === evt.id);
          const checked = evtParts.filter((p) => p.checkedIn).length;
          return (
            <div
              key={evt.id}
              className="event-card card-surface flex flex-col p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <EventStatusBadge status={evt.status} />
                    <span className="rounded-full bg-brand-teal-soft px-2 py-0.5 text-[10px] font-semibold text-brand-teal">
                      {evt.eventType === 'college' ? 'College' : 'BacktoBase'}
                    </span>
                    {evt.volunteerScanEnabled && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-amber-light px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink">
                        <Unlock className="h-3 w-3 text-brand-orange-ink" />
                        Scan On
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-ink-subtle">{evt.category}</span>
                </div>

                <div className="mt-4 flex items-center gap-3">
                  <ArenaIcon name="events" className="h-11 w-11" />
                  <h2 className="font-display text-xl font-semibold leading-tight text-ink">{evt.name}</h2>
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                  {evt.description}
                </p>

                <dl className="event-meta mt-4">
                  <div><dt>Date &amp; time</dt><dd>{formatDate(evt.date)} · {formatTime(evt.time)}</dd></div>
                  <div><dt>Venue</dt><dd>{evt.venue}, {evt.city}</dd></div>
                </dl>
              </div>

              <div className="mt-5 flex flex-wrap gap-3 items-center justify-between border-t border-border-subtle pt-4">
                <div className="text-xs">
                  <span className="font-semibold text-ink">{checked}/{evtParts.length}</span>{' '}
                  <span className="text-ink-subtle">checked in · cap {evt.capacity}</span>
                </div>
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setEventToDelete(evt)}
                      className="event-delete min-h-11 px-3 text-xs font-semibold"
                      aria-label={`Delete ${evt.name}`}
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => selectEvent(evt.id)}
                    className="btn-primary min-h-11 py-1.5 text-xs"
                  >
                    Open event
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        {filteredEvents.length === 0 && (
          <div className="card-surface col-span-full p-10 text-center text-sm text-ink-subtle">
            {isManager
              ? 'No events match this status filter.'
              : 'You have not been assigned to any events yet.'}
          </div>
        )}
      </div>

    </div>
      )}

      {/* Create / Edit Event Modal */}
      {showCreateModal && (
        <dialog ref={node=>{ if(node && !node.open) node.showModal(); }}
          onCancel={e=>{ if (eventSaving.current) e.preventDefault(); else setShowCreateModal(false); }} className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none items-center justify-center bg-ink/45 p-3"
          aria-modal="true"
          aria-label={editingEventId ? 'Edit Event' : 'Create New Event'}
        >
          <form noValidate onSubmit={e=>{e.preventDefault();handleSaveClick();}} className="card-surface max-h-[92vh] w-full max-w-xl overflow-y-auto p-4 sm:p-6 shadow-elevated">
            <div className="flex items-start justify-between border-b border-border-subtle pb-4">
              <div>
                <p className="label-kicker">B2B ARENA · Event Builder</p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ink">
                  {editingEventId ? 'Edit Event' : 'Create New Event'}
                </h2>
              </div>
              <button
                type="button"
                disabled={isSavingEvent}
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-ink-subtle hover:bg-canvas-subtle"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {summary}
            {eventSaveFailed && !showInformConfirm && <p role="alert" className="text-sm text-red-700">{notice || 'Could not save the event. Check the workspace before retrying.'}</p>}
            <div className="mt-5 space-y-4">
              <div>
                <label className="label-kicker block mb-1.5" htmlFor="evt-name">
                  Event Name *
                </label>
                <input
                  id="evt-name" autoComplete="off"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. BacktoBase Founders Roundtable"
                  className="input-field"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="label-kicker block mb-1.5" htmlFor="evt-type">
                    Event Type
                  </label>
                  <select
                    id="evt-type"
                    value={form.eventType}
                    onChange={(e) =>
                      setForm({ ...form, eventType: e.target.value as EventType })
                    }
                    className="input-field"
                  >
                    <option value="backtobase">BacktoBase Community</option>
                    <option value="college">College Event</option>
                  </select>
                </div>
                <div>
                  <label className="label-kicker block mb-1.5" htmlFor="evt-tz">
                    Timezone
                  </label>
                  <select
                    id="evt-tz"
                    value={form.timezone}
                    onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                    className="input-field"
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York (EST)</option>
                  </select>
                </div>
              </div>

              {form.eventType === 'college' && (
                <div>
                  <label className="label-kicker block mb-1.5" htmlFor="evt-college">
                    College / Campus Name
                  </label>
                  <input
                    id="evt-college" autoComplete="organization"
                    type="text"
                    value={form.collegeName}
                    onChange={(e) => setForm({ ...form, collegeName: e.target.value })}
                    placeholder="e.g. IIIT Hyderabad, CBIT, JNTU"
                    className="input-field"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="label-kicker block mb-1.5" htmlFor="evt-date">
                    Date *
                  </label>
                  <input
                    id="evt-date"
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
                <div>
                  <label className="label-kicker block mb-1.5" htmlFor="evt-time">
                    Start Time
                  </label>
                  <input
                    id="evt-time" required
                    type="time"
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-kicker block mb-1.5" htmlFor="evt-cap">
                    Capacity
                  </label>
                  <input
                    id="evt-cap" required
                    type="number"
                    min={1}
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) || 0 })}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="label-kicker block mb-1.5" htmlFor="evt-venue">
                    Venue *
                  </label>
                  <input
                    id="evt-venue" autoComplete="street-address"
                    type="text"
                    value={form.venue}
                    onChange={(e) => setForm({ ...form, venue: e.target.value })}
                    placeholder="e.g. T-Hub Phase 2, Raidurg"
                    className="input-field"
                    required
                  />
                </div>
                <div>
                  <label className="label-kicker block mb-1.5" htmlFor="evt-category">
                    Category
                  </label>
                  <select
                    id="evt-category"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="input-field"
                  >
                    <option>Community Meetup</option>
                    <option>Workshop</option>
                    <option>Hackathon</option>
                    <option>Showcase</option>
                    <option>Panel Discussion</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="label-kicker block mb-1.5" htmlFor="evt-desc">
                  Description
                </label>
                <textarea
                  id="evt-desc"
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Share what attendees, speakers, and volunteers should know…"
                  className="input-field resize-none"
                />
              </div>

              <div>
                <label className="label-kicker block mb-1.5" htmlFor="evt-notes">
                  Internal Ops Notes
                </label>
                <input
                  id="evt-notes"
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional logistics note for leads & volunteers"
                  className="input-field"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-border-subtle pt-4">
              <button
                type="button"
                disabled={isSavingEvent}
                onClick={() => setShowCreateModal(false)}
                className="btn-ghost text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingEvent}
                className="btn-primary text-xs"
              >
                {isSavingEvent ? 'Saving…' : 'Save Event'}
              </button>
            </div>
          </form>
        </dialog>
      )}

      {/* Confirm Inform Team Modal after clicking Save Event */}
      {showInformConfirm && (
        <dialog ref={node=>{ if(node && !node.open) node.showModal(); }}
          onCancel={e=>{ if (eventSaving.current) e.preventDefault(); else setShowInformConfirm(false); }} className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none items-center justify-center bg-ink/45 p-3"
          aria-modal="true"
          aria-label="Inform Team Confirmation"
        >
          <div className="card-surface w-full max-w-md p-6 shadow-elevated space-y-4">
            <div>
              <p className="label-kicker text-brand-orange-ink">Save Event</p>
              <h2 className="mt-1 font-display text-xl font-semibold text-ink">
                Inform Team &amp; Volunteers?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                If you confirm, <strong className="text-ink">{form.name}</strong> will be announced in
                Central Chat and made visible to Team Lead, Co-Lead, and Volunteers. Otherwise it
                will be saved as a draft for Admin, Team Lead, and Co-Lead only.
              </p>
            </div>
            {eventSaveFailed && <p role="alert" className="text-sm text-red-700">{notice || 'Could not save the event. Check the workspace before retrying.'}</p>}
            <div className="flex flex-col gap-2 border-t border-border-subtle pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isSavingEvent}
                onClick={() => setShowInformConfirm(false)}
                className="btn-ghost text-xs"
              >
                Back
              </button>
              <button
                type="button"
                disabled={isSavingEvent}
                onClick={() => handleFinalizeCreate(false)}
                className="btn-secondary text-xs"
              >
                Save Draft (Leads Only)
              </button>
              <button
                type="button"
                disabled={isSavingEvent}
                onClick={() => handleFinalizeCreate(true)}
                className="btn-primary text-xs"
              >
                {isSavingEvent ? 'Saving…' : 'Confirm & Inform Team'}
              </button>
            </div>
          </div>
        </dialog>
      )}

      {deleteModal}
    </>
  );
};
