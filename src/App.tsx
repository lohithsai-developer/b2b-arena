import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useArena } from './context/ArenaContext';
import type { NavSection } from './types';
import { buildRoutePath, parseRoutePath, type ParsedRoute } from './utils/router';
import { BacktoBaseLoader } from './components/ui/BacktoBaseLoader';
import { LoginView } from './components/LoginView';
import { AppShell } from './components/AppShell';
import { OverviewView } from './components/OverviewView';

const EventsView = lazy(() =>
  import('./components/EventsView').then((m) => ({ default: m.EventsView }))
);
const AttendeesView = lazy(() =>
  import('./components/AttendeesView').then((m) => ({ default: m.AttendeesView }))
);
const QRScannerView = lazy(() =>
  import('./components/QRScannerView').then((m) => ({ default: m.QRScannerView }))
);
const ChatView = lazy(() =>
  import('./components/ChatView').then((m) => ({ default: m.ChatView }))
);
const TasksView = lazy(() =>
  import('./components/TasksView').then((m) => ({ default: m.TasksView }))
);
const UsersView = lazy(() =>
  import('./components/UsersView').then((m) => ({ default: m.UsersView }))
);
const AuditLogView = lazy(() =>
  import('./components/AuditLogView').then((m) => ({ default: m.AuditLogView }))
);
const EmailAutomationView = lazy(() =>
  import('./components/EmailAutomationView').then((m) => ({ default: m.EmailAutomationView }))
);
const EmailCredentialsView = lazy(() =>
  import('./components/EmailCredentialsView').then((m) => ({ default: m.EmailCredentialsView }))
);

export function App() {
  const { state, currentUser, isManager, isCoLead } = useArena();
  const [route, setRoute] = useState<ParsedRoute>(() =>
    typeof window !== 'undefined'
      ? parseRoutePath(window.location.pathname, window.location.search)
      : { section: 'overview' }
  );
  const [bootLoading, setBootLoading] = useState(() => {
    try {
      return !sessionStorage.getItem('b2b_arena_booted');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!bootLoading) return;
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem('b2b_arena_booted', '1');
      } catch {
        // ignore
      }
      setBootLoading(false);
    }, 450);
    return () => clearTimeout(timer);
  }, [bootLoading]);

  // Listen to browser Back / Forward buttons
  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoutePath(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((section: NavSection, param?: string | null, replace = false) => {
    const nextPath = buildRoutePath(section, param);
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState({}, '', nextPath);
      } else {
        window.history.pushState({}, '', nextPath);
      }
    }
    setRoute({ section, param: param || undefined });
  }, []);

  // Security guard: enforce role & event-level permissions on URL changes
  useEffect(() => {
    if (!currentUser) return;

    const { section, param } = route;

    // 1. Role-level route protection
    const isAdmin = currentUser.role === 'admin';
    const isPartner = currentUser.role === 'partner';

    if (isPartner && section !== 'overview' && section !== 'events') {
      navigate('overview', null, true);
      return;
    }
    if ((section === 'users' || section === 'audit') && !isAdmin) {
      navigate('overview', null, true);
      return;
    }
    if (section === 'attendees' && !isManager) {
      navigate('overview', null, true);
      return;
    }
    if ((section === 'email_automation' || section === 'email_credentials') && !isCoLead) {
      navigate('overview', null, true);
      return;
    }

    // 2. Event-level parameter validation & Volunteer/Partner isolation
    if (
      param &&
      (section === 'events' || section === 'scanner' || section === 'email_automation')
    ) {
      if (section === 'email_automation' && param === 'general') {
        return;
      }
      const targetEvent = state.events.find((e) => e.id === param);
      if (!targetEvent) {
        navigate(section, null, true);
        return;
      }
      if (
        isPartner &&
        (targetEvent.status === 'draft' ||
          !(currentUser.assignedEventIds || []).includes(targetEvent.id))
      ) {
        navigate('events', null, true);
        return;
      }
      if (
        !isManager &&
        !isPartner &&
        (targetEvent.status === 'draft' || !targetEvent.assignedVolunteerIds.includes(currentUser.id))
      ) {
        navigate(section, null, true);
        return;
      }
    }

    // 3. Chat channel parameter validation
    if (param && section === 'chat') {
      const isCore = param === 'announcements' || param === 'general';
      const isGroup = (state.chatGroups || []).some((g) => g.id === param);
      const targetEvt = state.events.find((e) => e.id === param);
      const canSeeEvt =
        targetEvt &&
        (isManager ||
          (targetEvt.status !== 'draft' && targetEvt.assignedVolunteerIds.includes(currentUser.id)));

      if (!isCore && !isGroup && !canSeeEvt) {
        navigate('chat', 'general', true);
        return;
      }
    }

    // Normalize bare `/` to `/overview`
    if (typeof window !== 'undefined' && window.location.pathname === '/' && !window.location.search) {
      window.history.replaceState({}, '', '/overview');
    }
  }, [currentUser, isManager, isCoLead, route, state.events, state.chatGroups, navigate]);

  if (bootLoading) {
    return <BacktoBaseLoader fullScreen />;
  }

  if (!currentUser) {
    return <LoginView />;
  }

  const activeSection = route.section;
  const routeParam = route.param || null;

  let content: React.ReactNode;
  if (activeSection === 'events') {
    content = (
      <EventsView
        initialEventId={routeParam}
        onSelectEvent={(eventId) => navigate('events', eventId)}
        onClearInitialEvent={() => navigate('events')}
        onOpenScanner={(eventId) => navigate('scanner', eventId)}
      />
    );
  } else if (activeSection === 'attendees' && isManager) {
    content = <AttendeesView />;
  } else if (activeSection === 'scanner' && currentUser.role !== 'partner') {
    content = (
      <QRScannerView
        initialEventId={routeParam}
        onSelectEvent={(eventId) => navigate('scanner', eventId)}
      />
    );
  } else if (activeSection === 'chat' && currentUser.role !== 'partner') {
    content = (
      <ChatView
        initialChannel={routeParam}
        onSelectChannel={(ch) => navigate('chat', ch)}
      />
    );
  } else if (activeSection === 'tasks' && currentUser.role !== 'partner') {
    content = <TasksView />;
  } else if (activeSection === 'users' && currentUser.role === 'admin') {
    content = <UsersView />;
  } else if (activeSection === 'audit' && currentUser.role === 'admin') {
    content = <AuditLogView />;
  } else if (activeSection === 'email_automation' && isCoLead) {
    content = (
      <EmailAutomationView
        initialEventId={routeParam}
        onSelectEvent={(eventId) => navigate('email_automation', eventId)}
        onOpenCredentials={() => navigate('email_credentials')}
      />
    );
  } else if (activeSection === 'email_credentials' && isCoLead) {
    content = <EmailCredentialsView />;
  } else {
    content = <OverviewView onNavigate={(sec, evtId) => navigate(sec, evtId)} />;
  }

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={(section) => navigate(section)}
    >
      <div key={activeSection} className="tab-transition">
        <Suspense
          fallback={
            <div className="flex min-h-[260px] items-center justify-center">
              <BacktoBaseLoader size="sm" label="Loading view…" />
            </div>
          }
        >
          {content}
        </Suspense>
      </div>
    </AppShell>
  );
}

export default App;
