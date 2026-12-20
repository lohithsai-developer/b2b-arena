import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Hash,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import type { Role } from '../types';
import { formatTimestamp } from '../utils/helpers';
import { RoleBadge } from './ui/RoleBadge';

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');
}

const AVATAR_STYLES: Record<Role, string> = {
  admin: 'bg-canvas-dark text-white',
  team_lead: 'bg-brand-orange text-white',
  co_lead: 'bg-brand-teal text-white',
  volunteer: 'bg-brand-amber text-ink',
  partner: 'bg-canvas-subtle text-ink-secondary',
};

interface ChatViewProps {
  initialChannel?: string | null;
  onSelectChannel?: (channel: string) => void;
}

export const ChatView: React.FC<ChatViewProps> = ({ initialChannel, onSelectChannel }) => {
  const {
    state,
    currentUser,
    isManager,
    sendMessage,
    togglePinMessage,
    deleteMessage,
    addChatGroup,
    removeChatGroup,
  } = useArena();
  const [channel, setChannel] = useState(initialChannel || 'general');

  useEffect(() => {
    if (initialChannel) setChannel(initialChannel);
  }, [initialChannel]);

  const selectChannel = (ch: string) => {
    setChannel(ch);
    setMobileChannelsOpen(false);
    onSelectChannel?.(ch);
  };
  const [draft, setDraft] = useState('');
  const [pinOnSend, setPinOnSend] = useState(false);
  const [showAddGroup, setShowAddGroup] = useState(false);
  const [mobileChannelsOpen, setMobileChannelsOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const feedEndRef = useRef<HTMLDivElement>(null);
  const isAdmin = currentUser?.role === 'admin';

  const visibleEvents = useMemo(() => {
    if (isManager || !currentUser) return state.events;
    return state.events.filter(
      (e) => e.status !== 'draft' && e.assignedVolunteerIds.includes(currentUser.id)
    );
  }, [state.events, isManager, currentUser]);

  const coreChannels = useMemo(
    () => [
      {
        id: 'announcements',
        label: 'Announcements',
        desc: 'Official updates & event broadcasts',
        icon: Megaphone,
      },
      {
        id: 'general',
        label: 'General Hub',
        desc: 'Team coordination across all events',
        icon: Hash,
      },
    ],
    []
  );

  const eventChannels = useMemo(
    () =>
      visibleEvents.map((e) => ({
        id: e.id,
        label: e.name,
        desc: `${e.venue} · ${e.city}`,
        icon: Hash,
      })),
    [visibleEvents]
  );

  const customGroups = useMemo(
    () =>
      (state.chatGroups || []).map((g) => ({
        id: g.id,
        label: g.name,
        desc: g.description || 'Team group channel',
        icon: Users,
        isCustomGroup: true,
      })),
    [state.chatGroups]
  );

  const allChannels = useMemo(
    () => [...coreChannels, ...customGroups, ...eventChannels],
    [coreChannels, customGroups, eventChannels]
  );

  const channelMessages = useMemo(
    () => state.messages.filter((m) => m.channel === channel),
    [state.messages, channel]
  );

  const pinnedMessages = channelMessages.filter((m) => m.pinned);
  const latestPinned = pinnedMessages[pinnedMessages.length - 1];
  const activeChannel = allChannels.find((c) => c.id === channel) || coreChannels[1];

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [channelMessages.length, channel]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendMessage(channel, draft, isManager && pinOnSend);
    setDraft('');
    setPinOnSend(false);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !groupName.trim()) return;
    const created = addChatGroup(groupName, groupDesc);
    setGroupName('');
    setGroupDesc('');
    setShowAddGroup(false);
    selectChannel(created.id);
  };

  const renderChannelButton = (
    c: (typeof allChannels)[number] & { isCustomGroup?: boolean }
  ) => {
    const Icon = c.icon;
    const active = channel === c.id;
    return (
      <div
        key={c.id}
        className={`group flex shrink-0 items-center justify-between gap-1 rounded-xl transition-colors md:w-full ${
          active
            ? 'bg-canvas-card text-ink shadow-card border border-border-subtle'
            : 'text-ink-muted hover:bg-canvas-card/60 hover:text-ink border border-transparent'
        }`}
      >
        <button
          type="button"
          onClick={() => selectChannel(c.id)}
          className="flex flex-1 items-center gap-2 min-w-0 px-3 py-2 text-left text-xs font-medium"
        >
          <Icon
            className={`h-3.5 w-3.5 shrink-0 ${
              active ? 'text-brand-orange-ink' : 'text-ink-subtle group-hover:text-ink-secondary'
            }`}
          />
          <span className={`truncate ${active ? 'font-semibold text-ink' : ''}`}>
            {c.label}
          </span>
        </button>
        {isAdmin && c.isCustomGroup && (
          <button
            type="button"
            onClick={() => {
              if (channel === c.id) selectChannel('general');
              removeChatGroup(c.id);
            }}
            className="mr-1.5 rounded-lg p-1 text-ink-subtle opacity-70 hover:bg-red-50 hover:text-red-700 hover:opacity-100"
            title={`Remove ${c.label}`}
            aria-label={`Remove ${c.label}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3 sm:space-y-5">
      <header className="hidden border-b border-border-subtle pb-5 sm:block">
        <p className="label-kicker">Communication Hub</p>
        <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink">
          Central Chat
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Unified workspace for Admin, Team Lead, Co-Lead, and Volunteers to coordinate events and
          on-ground operations.
        </p>
      </header>

      <div className="card-surface flex h-[calc(100dvh-160px)] min-h-[460px] flex-col overflow-hidden md:grid md:h-[calc(100dvh-220px)] md:min-h-[540px] md:max-h-[720px] md:grid-cols-12">
        {/* Desktop Channels Sidebar */}
        <aside className="hidden flex-col gap-4 overflow-y-auto border-r border-border-subtle bg-canvas-subtle/60 p-3.5 md:col-span-4 md:flex lg:col-span-3">
          <div>
            <p className="label-kicker px-2.5 pb-2">Core Channels</p>
            <div className="space-y-1">{coreChannels.map(renderChannelButton)}</div>
          </div>

          <div className="border-t border-border-subtle pt-3">
            <div className="flex items-center justify-between px-2.5 pb-2">
              <p className="label-kicker">Groups</p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddGroup((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-canvas-card px-2 py-0.5 text-[10px] font-semibold text-brand-orange-ink hover:border-brand-orange"
                >
                  {showAddGroup ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                  {showAddGroup ? 'Cancel' : 'Add'}
                </button>
              )}
            </div>

            {isAdmin && showAddGroup && (
              <form
                onSubmit={handleCreateGroup}
                className="mb-2.5 space-y-2 rounded-xl border border-border-subtle bg-canvas-card p-2.5 shadow-card"
              >
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Group name (e.g. Logistics)"
                  className="input-field py-1.5 text-xs"
                  autoFocus
                  required
                />
                <input
                  type="text"
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="Description (optional)"
                  className="input-field py-1.5 text-xs"
                />
                <button type="submit" className="btn-primary w-full py-1.5 text-xs">
                  Create Group
                </button>
              </form>
            )}

            <div className="space-y-1">
              {customGroups.map(renderChannelButton)}
              {customGroups.length === 0 && !showAddGroup && (
                <p className="px-2.5 text-[11px] text-ink-subtle">
                  {isAdmin ? 'Click + Add to create a group.' : 'No custom groups yet.'}
                </p>
              )}
            </div>
          </div>

          {eventChannels.length > 0 && (
            <div className="border-t border-border-subtle pt-3">
              <p className="label-kicker px-2.5 pb-2">Event Channels</p>
              <div className="space-y-1">{eventChannels.map(renderChannelButton)}</div>
            </div>
          )}
        </aside>

        {/* Right Conversation Pane */}
        <div className="relative flex min-h-0 flex-1 flex-col bg-canvas-card md:col-span-8 lg:col-span-9">
          {/* Channel Header */}
          <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-canvas-card px-4 py-3 sm:px-5 sm:py-3.5">
            <button
              type="button"
              onClick={() => setMobileChannelsOpen((v) => !v)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left md:pointer-events-none"
              aria-expanded={mobileChannelsOpen}
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10 text-brand-orange-ink">
                {channel === 'announcements' ? (
                  <Megaphone className="h-4 w-4" />
                ) : (
                  <Hash className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate font-display text-base font-semibold text-ink">
                    {activeChannel.label}
                  </h2>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-ink-subtle transition-transform md:hidden ${
                      mobileChannelsOpen ? 'rotate-180 text-brand-orange-ink' : ''
                    }`}
                  />
                </div>
                <p className="truncate text-[11px] text-ink-subtle">{activeChannel.desc}</p>
              </div>
            </button>

            <span className="shrink-0 rounded-full border border-border-subtle bg-canvas-subtle px-2.5 py-1 text-[11px] font-medium text-ink-muted">
              {channelMessages.length} msg{channelMessages.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* Mobile Expandable Channel Switcher */}
          {mobileChannelsOpen && (
            <div className="max-h-[65%] overflow-y-auto border-b border-border-subtle bg-canvas-subtle/95 p-3.5 space-y-3 md:hidden">
              <div>
                <p className="label-kicker px-2 pb-1.5">Core Channels</p>
                <div className="space-y-1">{coreChannels.map(renderChannelButton)}</div>
              </div>

              <div className="border-t border-border-subtle pt-2.5">
                <div className="flex items-center justify-between px-2 pb-1.5">
                  <p className="label-kicker">Groups</p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setShowAddGroup((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-canvas-card px-2 py-0.5 text-[10px] font-semibold text-brand-orange-ink"
                    >
                      {showAddGroup ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      {showAddGroup ? 'Cancel' : 'Add'}
                    </button>
                  )}
                </div>
                {isAdmin && showAddGroup && (
                  <form
                    onSubmit={handleCreateGroup}
                    className="mb-2 space-y-2 rounded-xl border border-border-subtle bg-canvas-card p-2.5"
                  >
                    <input
                      type="text"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      placeholder="Group name (e.g. Logistics)"
                      className="input-field py-1.5 text-xs"
                      required
                    />
                    <input
                      type="text"
                      value={groupDesc}
                      onChange={(e) => setGroupDesc(e.target.value)}
                      placeholder="Description (optional)"
                      className="input-field py-1.5 text-xs"
                    />
                    <button type="submit" className="btn-primary w-full py-1.5 text-xs">
                      Create Group
                    </button>
                  </form>
                )}
                <div className="space-y-1">
                  {customGroups.map(renderChannelButton)}
                  {customGroups.length === 0 && !showAddGroup && (
                    <p className="px-2 text-[11px] text-ink-subtle">No custom groups yet.</p>
                  )}
                </div>
              </div>

              {eventChannels.length > 0 && (
                <div className="border-t border-border-subtle pt-2.5">
                  <p className="label-kicker px-2 pb-1.5">Event Channels</p>
                  <div className="space-y-1">{eventChannels.map(renderChannelButton)}</div>
                </div>
              )}
            </div>
          )}

          {/* Pinned Update Strip */}
          {latestPinned && (
            <div className="flex items-start gap-2 border-b border-brand-amber/30 bg-brand-amber-light/35 px-4 py-2 text-xs sm:px-5">
              <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-orange-ink" />
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-brand-orange-ink">Pinned: </span>
                <span className="text-ink-secondary">{latestPinned.text}</span>
              </div>
            </div>
          )}

          {/* Editorial Message Feed */}
          <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-4 sm:px-5">
            {channelMessages.map((m) => {
              const mine = m.senderId === currentUser?.id;
              return (
                <article
                  key={m.id}
                  className={`group flex items-start gap-2.5 sm:gap-3 ${
                    mine ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold shadow-xs ${AVATAR_STYLES[m.senderRole]}`}
                    aria-hidden="true"
                  >
                    {getInitials(m.senderName)}
                  </div>

                  <div
                    className={`min-w-0 max-w-[85%] rounded-2xl border px-3.5 py-2.5 sm:max-w-[78%] ${
                      mine
                        ? 'rounded-tr-sm border-brand-amber/35 bg-brand-amber-light/35'
                        : 'rounded-tl-sm border-border-subtle bg-canvas-subtle/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="text-xs font-semibold text-ink">
                        {m.senderName}
                        {mine && (
                          <span className="ml-1 text-[10px] font-normal text-ink-subtle">
                            (you)
                          </span>
                        )}
                      </span>
                      <RoleBadge role={m.senderRole} compact />
                      <span className="text-[10px] text-ink-subtle sm:text-[11px]">
                        {formatTimestamp(m.createdAt)}
                      </span>

                      {(isManager || isAdmin) && (
                        <div className="ml-auto flex items-center gap-0.5">
                          {isManager && (
                            <button
                              type="button"
                              onClick={() => togglePinMessage(m.id)}
                              className={`rounded-md p-1 transition-opacity ${
                                m.pinned
                                  ? 'text-brand-orange-ink opacity-100'
                                  : 'text-ink-subtle opacity-75 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-canvas-card'
                              }`}
                              title={m.pinned ? 'Unpin message' : 'Pin message'}
                              aria-label={m.pinned ? 'Unpin message' : 'Pin message'}
                            >
                              <Pin className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => deleteMessage(m.id)}
                              className="rounded-md p-1 text-ink-subtle opacity-75 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 hover:bg-red-50 hover:text-red-700"
                              title="Delete message"
                              aria-label={`Delete message from ${m.senderName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-secondary whitespace-pre-wrap break-words">
                      {m.text}
                    </p>
                  </div>
                </article>
              );
            })}

            {channelMessages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-canvas-subtle text-ink-subtle">
                  <MessageSquare className="h-5 w-5" />
                </span>
                <p className="mt-3 font-display text-base font-semibold text-ink">
                  Start the conversation in #{activeChannel.label}
                </p>
                <p className="mt-1 max-w-xs text-xs text-ink-subtle">
                  Share instructions, check-in updates, or announcements with your team below.
                </p>
              </div>
            )}
            <div ref={feedEndRef} />
          </div>

          {/* Composer Dock */}
          <form
            onSubmit={handleSend}
            className="border-t border-border-subtle bg-canvas-subtle/40 p-2.5 sm:p-3.5"
          >
            <div className="flex items-center gap-1.5 rounded-full border border-border-strong bg-canvas-card p-1.5 pl-3.5 shadow-card focus-within:border-brand-orange focus-within:ring-2 focus-within:ring-brand-orange/15">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Message #${activeChannel.label}…`}
                className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-ink placeholder:text-ink-subtle/75 focus:outline-none"
              />

              {isManager && (
                <button
                  type="button"
                  onClick={() => setPinOnSend((v) => !v)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    pinOnSend
                      ? 'bg-brand-amber-light text-brand-orange-ink'
                      : 'text-ink-subtle hover:bg-canvas-subtle hover:text-ink'
                  }`}
                  title="Pin this message when sent"
                  aria-label="Pin this message when sent"
                >
                  <Pin className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Pin</span>
                </button>
              )}

              <button
                type="submit"
                disabled={!draft.trim()}
                className="btn-primary h-9 shrink-0 px-3.5 text-xs sm:px-4"
                aria-label="Send message"
              >
                <Send className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
