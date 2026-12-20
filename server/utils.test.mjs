import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoutePath, buildRoutePath } from '../src/utils/router.ts';
import { escapeCSVCell, generateId, markEmailDeliveries, parseParticipantsCSV, renderEmailTemplate } from '../src/utils/helpers.ts';
import { createScanLatch } from '../src/utils/scanner.ts';

test('routes tolerate malformed encoding', () => {
  assert.deepEqual(parseRoutePath('/events/%'), { section: 'overview' });
  assert.deepEqual(parseRoutePath(buildRoutePath('events', 'a/b')), { section: 'events', param: 'a/b' });
});

test('generated IDs contain independent random values', () => {
  const ids = Array.from({ length: 100 }, () => generateId('reg'));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => /^reg-[a-f0-9]{32}$/.test(id)));
});

test('template values cannot inject HTML or expand other placeholders', () => {
  const vars = { name: '<img src=x> $& {{email}}', email: 'a&b@example.com', linkedin: 'javascript:alert(1)' };
  assert.equal(renderEmailTemplate('{{name}} {{email}} {{linkedin}}', vars),
    '&lt;img src=x&gt; $&amp; {{email}} a&amp;b@example.com ');
  assert.equal(renderEmailTemplate('{{email}}', vars, true), 'a&b@example.com');
  assert.equal(renderEmailTemplate('{{qr_code}}', { name: '', qr_code: '" onerror="x' }), '');
});

test('CSV cells escape quotes and prevent spreadsheet formulas', () => {
  assert.equal(escapeCSVCell('  =1+1'), '"\'  =1+1"');
  assert.equal(escapeCSVCell('Hello "there"'), '"Hello ""there"""');
  assert.equal(parseParticipantsCSV('Name,Email,Mobile\nSam,sam@example.com,' + escapeCSVCell('+91 1234567890'))[0].mobile, '+91 1234567890');
});

test('CSV imports quoted commas, quotes and newlines without splitting records', () => {
  const rows = parseParticipantsCSV('\uFEFFTeam Name,Name,Email\r\nAlpha,"O""Brien,\nSam",sam@example.com\r\n,Pat,pat@example.com');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'O"Brien,\nSam');
  assert.equal(rows[1].teamName, 'Alpha');
  assert.throws(() => parseParticipantsCSV('Name,Email\n"broken'), /unclosed/);
});

test('camera accepts a held pass once and permits a deliberate rescan', () => {
  const accept = createScanLatch();
  assert.equal(accept('first'), true);
  assert.equal(accept('first'), false);
  accept(); accept();
  assert.equal(accept('first'), false);
  assert.equal(accept('second'), true);
  accept(); accept(); accept();
  assert.equal(accept('second'), true);
});

test('only delivered registrations in the selected event are marked emailed', () => {
  const participants = [
    { id: 'sent', eventId: 'a' }, { id: 'failed', eventId: 'a' }, { id: 'other', eventId: 'b' },
  ];
  const updated = markEmailDeliveries(participants, 'a', new Set(['sent', 'other']), 'now');
  assert.equal(updated[0].emailedAt, 'now');
  assert.equal(updated[1].emailedAt, undefined);
  assert.equal(updated[2].emailedAt, undefined);
  assert.equal(participants[0].emailedAt, undefined);
});
