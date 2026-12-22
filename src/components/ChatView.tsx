import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, MoreHorizontal, Pin, Plus, Search, Send, Trash2 } from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { ROLE_LABELS } from '../data/catalog';
import type { Role } from '../types';
import { ArenaIcon, type ArenaIconName } from './ui/ArenaIcon';
import './chat.css';

interface ChatViewProps {
  initialChannel?: string | null;
  onSelectChannel?: (channel: string) => void;
}

interface Channel {
  id: string;
  name: string;
  description: string;
  icon: ArenaIconName;
}

const WORKSPACE_CHANNELS: Channel[] = [
  { id: 'general', name: 'General Hub', description: 'Team coordination across all events', icon: 'chat' },
  { id: 'announcements', name: 'Announcements', description: 'Official updates and event broadcasts', icon: 'mail' },
];

const AVATAR_STYLES: Record<Role, string> = {
  admin: 'chat-avatar-admin',
  team_lead: 'chat-avatar-lead',
  co_lead: 'chat-avatar-colead',
  volunteer: 'chat-avatar-volunteer',
  partner: 'chat-avatar-partner',
};

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
}

function dayLabel(date: string) {
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return '';
  if (value.toDateString() === new Date().toDateString()) return 'Today';
  return value.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function messageTime(date: string) {
  const value = new Date(date);
  return Number.isNaN(value.getTime()) ? '' : value.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export const ChatView: React.FC<ChatViewProps> = ({ initialChannel, onSelectChannel }) => {
  const { state, currentUser, notice, isManager, sendMessage, togglePinMessage, deleteMessage, addChatGroup, removeChatGroup } = useArena();
  const [channel, setChannel] = useState(initialChannel || 'general');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [pinOnSend, setPinOnSend] = useState(false);
  const [sending, setSending] = useState(false);
  const [failedChannel, setFailedChannel] = useState<string | null>(null);
  const sendLock = useRef(false);
  const [query, setQuery] = useState('');
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [addingGroup, setAddingGroup] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupFailed, setGroupFailed] = useState(false);
  const groupLock = useRef(false);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [confirmation, setConfirmation] = useState<{ kind: 'message' | 'group'; id: string; name: string } | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lastChannel = useRef<string | null>(null);
  const atBottom = useRef(true);
  const isAdmin = currentUser?.role === 'admin';
  const draft = drafts[channel] || '';

  useEffect(() => { setChannel(initialChannel || 'general'); }, [initialChannel]);
  useEffect(() => {
    if (channelsOpen) searchRef.current?.focus();
  }, [channelsOpen]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (confirmation && !dialog?.open) dialog?.showModal();
    if (!confirmation && dialog?.open) dialog.close();
  }, [confirmation]);

  const groups = (state.chatGroups || []).map((group) => ({
    id: group.id, name: group.name, description: group.description || 'Team group channel', icon: 'chat' as const,
  }));
  const events = useMemo(() => state.events
    .filter((event) => isManager || (currentUser && event.status !== 'draft' && event.assignedVolunteerIds.includes(currentUser.id)))
    .map((event) => ({ id: event.id, name: event.name, description: `${event.venue} · ${event.city}`, icon: 'events' as const })),
  [state.events, isManager, currentUser]);
  const sections = [
    { label: 'Workspace', channels: WORKSPACE_CHANNELS },
    { label: 'Groups', channels: groups },
    { label: 'Events', channels: events },
  ];
  const allChannels = sections.flatMap((section) => section.channels);
  const active = allChannels.find((item) => item.id === channel) || WORKSPACE_CHANNELS[0];
  const messages = useMemo(() => state.messages.filter((message) => message.channel === channel), [state.messages, channel]);
  const pinnedMessages = messages.filter((message) => message.pinned);
  const pinned = pinnedMessages[pinnedMessages.length - 1];

  useLayoutEffect(() => {
    const feed = feedRef.current;
    if (feed && lastChannel.current !== channel) {
      feed.scrollTop = messages.length <= 2 ? 0 : feed.scrollHeight;
      atBottom.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 48;
    } else if (feed && atBottom.current) feed.scrollTop = feed.scrollHeight;
    lastChannel.current = channel;
  }, [channel, messages.length]);

  function closeChannels() {
    setChannelsOpen(false);
    setQuery('');
    setAddingGroup(false);
    if (channelsOpen) requestAnimationFrame(() => pickerRef.current?.focus());
  }

  function selectChannel(id: string) {
    if (id === channel) { closeChannels(); return; }
    setPinOnSend(false);
    setChannel(id);
    closeChannels();
    onSelectChannel?.(id);
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (sendLock.current || !draft.trim()) return;
    const sentChannel = channel;
    const sentDraft = draft;
    sendLock.current = true;
    setSending(true);
    setFailedChannel(null);
    atBottom.current = true;
    try {
      if (!await sendMessage(sentChannel, sentDraft, isManager && pinOnSend)) {
        setFailedChannel(sentChannel);
        return;
      }
      setDrafts((previous) => previous[sentChannel] === sentDraft ? { ...previous, [sentChannel]: '' } : previous);
      setPinOnSend(false);
    } catch {
      setFailedChannel(sentChannel);
    } finally {
      sendLock.current = false;
      setSending(false);
    }
  }

  async function createGroup(event: React.FormEvent) {
    event.preventDefault();
    if (!isAdmin || !groupName.trim() || groupLock.current) return;
    groupLock.current = true;
    setCreatingGroup(true);
    setGroupFailed(false);
    try {
      const group = await addChatGroup(groupName, groupDescription);
      if (!group) {
        setGroupFailed(true);
        return;
      }
      setGroupName('');
      setGroupDescription('');
      setAddingGroup(false);
      selectChannel(group.id);
    } catch {
      setGroupFailed(true);
    } finally {
      groupLock.current = false;
      setCreatingGroup(false);
    }
  }

  function confirmRemoval() {
    if (!confirmation || !isAdmin) return;
    if (confirmation.kind === 'message') deleteMessage(confirmation.id);
    else {
      if (channel === confirmation.id) selectChannel('general');
      removeChatGroup(confirmation.id);
    }
    setConfirmation(null);
  }

  function jumpToPin() {
    if (!pinned) return;
    const feed = feedRef.current;
    const target = document.getElementById(`chat-message-${pinned.id}`);
    if (feed && target) {
      feed.scrollTop += target.getBoundingClientRect().top - feed.getBoundingClientRect().top - 12;
      target.focus({ preventScroll: true });
    }
  }

  return (
    <div className="chat-page">
      <header className="chat-page-heading">
        <p className="label-kicker text-brand-teal">Team workspace <span aria-hidden="true">/</span> Communication</p>
        <h1>Central Chat</h1>
        <p>Keep your team coordinated across events and groups.</p>
      </header>

      <div className="chat-workspace" data-channels-open={channelsOpen}>
        <aside id="chat-channel-directory" className="chat-sidebar" aria-label="Chat channels" onKeyDown={(event) => {
          if (event.key === 'Escape' && channelsOpen) closeChannels();
        }}>
          <div className="chat-sidebar-heading">
            <button type="button" className="chat-back" onClick={closeChannels} aria-label="Back to conversation"><ArrowLeft size={18} /></button>
            <h2>Channels</h2>
            <span className="chat-channel-count">{allChannels.length}<span className="sr-only"> channels</span></span>
          </div>
          <label className="chat-search">
            <Search size={17} aria-hidden="true" />
            <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search channels" aria-label="Search channels" />
          </label>
          <nav className="chat-channel-list" aria-label="Channels">
            {sections.map(({ label, channels }) => {
              const filtered = channels.filter((item) => `${item.name} ${item.description}`.toLowerCase().includes(query.trim().toLowerCase()));
              if (query && !filtered.length) return null;
              return <section className="chat-channel-section" key={label}>
                <div className="chat-section-heading">
                  <h3>{label}</h3>
                  {label === 'Groups' && isAdmin && !query && <button type="button" disabled={creatingGroup} className="chat-small-action" onClick={() => { setGroupFailed(false); setAddingGroup((value) => !value); }} aria-label={addingGroup ? 'Cancel new group' : 'Create group'}>{addingGroup ? <Check size={16} /> : <Plus size={16} />}</button>}
                </div>
                {label === 'Groups' && addingGroup && isAdmin && !query && <form className="chat-group-form" onSubmit={createGroup}>
                  <label>Group name<input className="input-field" required maxLength={120} disabled={creatingGroup} value={groupName} onChange={(event) => setGroupName(event.target.value)} /></label>
                  <label>Description<input className="input-field" maxLength={500} disabled={creatingGroup} value={groupDescription} onChange={(event) => setGroupDescription(event.target.value)} /></label>
                  {groupFailed && <p role="alert" className="text-sm text-red-700">{notice || 'Group creation could not be confirmed. Check the channel list before retrying.'}</p>}
                  <button className="btn-primary" disabled={creatingGroup} type="submit">{creatingGroup ? 'Creating…' : 'Create group'}</button>
                </form>}
                {filtered.map((item) => <div key={item.id} className={`chat-channel-row ${channel === item.id ? 'is-active' : ''}`}>
                  <button type="button" className="chat-channel-button" onClick={() => selectChannel(item.id)} aria-current={channel === item.id ? 'page' : undefined}>
                    <ArenaIcon name={item.icon} className="chat-channel-icon" />
                    <span>{item.name}</span>
                  </button>
                  {label === 'Groups' && isAdmin && <button type="button" className="chat-small-action" aria-label={`Remove ${item.name}`} onClick={() => setConfirmation({ kind: 'group', id: item.id, name: item.name })}><Trash2 size={15} /></button>}
                </div>)}
                {label === 'Groups' && !filtered.length && !addingGroup && <p className="chat-no-groups">No groups yet</p>}
              </section>;
            })}
            {query && !allChannels.some((item) => `${item.name} ${item.description}`.toLowerCase().includes(query.trim().toLowerCase())) && <p className="chat-no-groups">No matching channels.</p>}
          </nav>
        </aside>

        <section className="chat-conversation" aria-label={`${active.name} conversation`}>
          <nav className="chat-quick-channels" aria-label="Quick channels">
            <div className="chat-quick-list">
              {(WORKSPACE_CHANNELS.some((item) => item.id === active.id) ? WORKSPACE_CHANNELS : [WORKSPACE_CHANNELS[0], active]).map((item) => <button
                type="button" key={item.id} className={`chat-quick-tab ${channel === item.id ? 'is-active' : ''}`}
                aria-current={channel === item.id ? 'page' : undefined} onClick={() => selectChannel(item.id)}>
                <ArenaIcon name={item.icon} className="chat-quick-icon" /><span>{item.name}</span>
              </button>)}
            </div>
            <button ref={pickerRef} type="button" className="chat-channel-picker" aria-label="Choose channel" aria-controls="chat-channel-directory" aria-expanded={channelsOpen} onClick={() => setChannelsOpen(true)}>Channels <ChevronDown size={16} /></button>
          </nav>
          <header className="chat-conversation-heading">
            <ArenaIcon name={active.icon} className="chat-heading-icon" />
            <div className="chat-heading-text">
              <div className="chat-heading-line">
                <h2>{active.name}</h2>
              </div>
              <p>{active.description}</p>
            </div>
          </header>

          {pinned && <button type="button" className="chat-pinned" onClick={jumpToPin}>
            <Pin size={16} aria-hidden="true" />
            <span><strong>Pinned message</strong><span className="chat-pinned-text">{pinned.text}</span></span>
          </button>}

          <div ref={feedRef} className="chat-feed" role="log" aria-label="Messages" aria-live="polite" onScroll={(event) => {
            const feed = event.currentTarget;
            atBottom.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 48;
          }}>
            {messages.map((message, index) => {
              const day = dayLabel(message.createdAt);
              const newDay = index === 0 || day !== dayLabel(messages[index - 1].createdAt);
              const mine = message.senderId === currentUser?.id;
              return <React.Fragment key={message.id}>
                {newDay && day && <div className="chat-date-divider"><span>{day}</span></div>}
                <article id={`chat-message-${message.id}`} tabIndex={-1} className={`chat-message ${mine ? 'is-mine' : ''}`}>
                  <span className={`chat-avatar ${AVATAR_STYLES[message.senderRole]}`} aria-hidden="true">{initials(message.senderName)}</span>
                  <div className="chat-message-content">
                    <div className="chat-message-meta">
                      <span className="chat-sender">{message.senderName}</span>
                      {mine && <span className="chat-you">You</span>}
                      <span className="chat-role">{ROLE_LABELS[message.senderRole]}</span>
                      <time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>
                      {message.pinned && <span className="chat-message-pin" title="Pinned"><Pin size={13} aria-label="Pinned" /></span>}
                    </div>
                    <p>{message.text}</p>
                  </div>
                  {(isManager || isAdmin) && <details className="chat-message-menu">
                    <summary aria-label={`Actions for ${message.senderName}'s message`}><MoreHorizontal size={18} /></summary>
                    <div className="chat-menu-options">
                      {isManager && <button type="button" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); togglePinMessage(message.id); }}><Pin size={15} />{message.pinned ? 'Unpin message' : 'Pin message'}</button>}
                      {isAdmin && <button type="button" className="chat-delete" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); setConfirmation({ kind: 'message', id: message.id, name: message.senderName }); }}><Trash2 size={15} />Delete message</button>}
                    </div>
                  </details>}
                </article>
              </React.Fragment>;
            })}
            {!messages.length && <div className="chat-empty">
              <ArenaIcon name="chat" className="chat-empty-icon" />
              <h3>Start the conversation</h3>
              <p>Share an update with the team in {active.name}.</p>
            </div>}
          </div>

          <form className="chat-composer" onSubmit={send}>
            <div className="chat-composer-box">
              <textarea rows={1} maxLength={5000} disabled={sending} value={draft} onChange={(event) => setDrafts((previous) => ({ ...previous, [channel]: event.target.value }))}
                aria-label={`Message ${active.name}`} placeholder={`Write a message to ${active.name}…`}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    if (draft.trim()) event.currentTarget.form?.requestSubmit();
                  }
                }} />
              <div className="chat-composer-actions">
                <span className="chat-compose-hint">Enter to send · Shift + Enter for a new line</span>
                {isManager && <button type="button" disabled={sending} className={`chat-pin-toggle ${pinOnSend ? 'is-active' : ''}`} aria-pressed={pinOnSend} onClick={() => setPinOnSend((value) => !value)}><Pin size={16} /> <span>Pin</span></button>}
                <button type="submit" className="chat-send" disabled={sending || !draft.trim()}><Send size={16} /> {sending ? 'Sending…' : 'Send'}</button>
              </div>
            </div>
            {failedChannel === channel && <p role="alert" className="mt-2 text-sm text-red-700">{notice || 'Message could not be confirmed. Check the conversation before retrying.'}</p>}
          </form>
        </section>
      </div>

      <dialog ref={dialogRef} className="chat-confirm" onCancel={() => setConfirmation(null)} onClose={() => setConfirmation(null)} aria-labelledby="chat-confirm-title">
        <div className="card-surface p-5">
          <h2 id="chat-confirm-title" className="font-display text-xl font-semibold">{confirmation?.kind === 'group' ? 'Remove group?' : 'Delete message?'}</h2>
          <p className="mt-2 text-sm text-ink-muted">{confirmation?.kind === 'group' ? `This removes ${confirmation.name} and its messages.` : `This removes the message from ${confirmation?.name}.`}</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setConfirmation(null)}>Cancel</button>
            <button type="button" className="btn-danger" onClick={confirmRemoval}>Remove</button>
          </div>
        </div>
      </dialog>
    </div>
  );
};
