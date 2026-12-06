import { InprocAgent } from '../../support/inproc-mcp';
import { APP, bootOAuth, sessionCookie } from '../../support/oauth-inproc';
import {
  expireViewLink,
  newestViewLink,
  png,
  tokenOf,
  type CaptureLinkOut,
  type ViewLinkOut,
} from '../../support/links';
import { accepted, answer, callRoute, capturePage, renderPage, uploadInproc } from '../../support/links-inproc';
import { allHistory, seed, type ItemOut, type PlaceOut } from '../../support/mcp';
import { withTestSql } from '../../support/sql';
import { pageText } from '../../support/web';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));
// The Settings screen holds client components calling useRouter; Jest mounts no app router.
jest.mock('next/navigation', () => ({
  ...jest.requireActual<object>('next/navigation'),
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, back() {}, forward() {}, prefetch() {} }),
}));

// R13 R16 Settings → View links (plan-w6.md, Web: "active links (view, target, created by, expires)") and
// R17 capture links whose target was deleted after the link was made (plan-w6.md, Web: the Capture screen
// and `POST /api/capture/[token]`), in process: the real screens rendered by React's server renderer.

let PNG: Uint8Array;
beforeAll(async () => {
  await bootOAuth();
  PNG = await png();
});

const settings = async (userId: string) => renderPage('settings', '/settings', {}, { cookie: await sessionCookie(userId) });
/** The View links section of the Settings screen, and its rows as visible text. */
function viewLinksSection(html: string) {
  const start = html.indexOf('id="view-links-heading"');
  const section = start < 0 ? '' : html.slice(start, html.indexOf('</section>', start));
  const rows = [...new Set(section.split(/<li[\s>]/).slice(1).map((r) => pageText(`<li ${r}`)))];
  return { found: start >= 0, rows };
}
const linkId = async (userId: string) => (await newestViewLink(userId)).id;

describe('R13 R16 Settings → View links lists view, target label and creator; expired and revoked absent', () => {
  test('R13 R16 each active link shows its view, its target and the key that made it', async () => {
    const one = await InprocAgent.connect();
    const two = await InprocAgent.connect({ userId: one.userId });
    const stranger = await InprocAgent.connect();
    const w = await seed(one, ' ls');
    const mk = async (agent: InprocAgent, args: Record<string, unknown>) => {
      await agent.ok<ViewLinkOut>('get_view_link', args);
      return linkId(one.userId);
    };
    await mk(one, { view: 'place', id: w.garage.id });
    await mk(one, { view: 'item', id: w.lamp.id });
    await mk(two, { view: 'search', query: 'needle-ls' });
    await mk(two, { view: 'activity' });
    const expiring = await mk(one, { view: 'item', id: w.drill.id });
    const revoking = await mk(two, { view: 'place', id: w.cabin.id });
    await stranger.ok('get_view_link', { view: 'search', query: 'stranger-needle-ls' });
    await stranger.close();

    const rowWith = (rows: string[], needle: RegExp) => rows.filter((r) => needle.test(r));
    const describeRows = (rows: string[]) => ({
      count: rows.length,
      place: rowWith(rows, /Garage/).map((r) => [/place/i.test(r), r.includes(one.key.name), r.includes(two.key.name)]),
      item: rowWith(rows, /Lamp ls/).map((r) => [/item/i.test(r), r.includes(one.key.name), r.includes(two.key.name)]),
      search: rowWith(rows, /needle-ls/).map((r) => [/search/i.test(r), r.includes(two.key.name), r.includes(one.key.name)]),
      // The activity link has no target name: its row is the one by the second key without a target.
      activity: rowWith(rows, /Activity/).map((r) => [r.includes(two.key.name), r.includes(one.key.name)]),
      drill: rowWith(rows, /Drill ls/).length,
      cabin: rowWith(rows, /Cabin ls/).length,
      stranger: rowWith(rows, /stranger-needle-ls/).length,
    });

    const before = await settings(one.userId);
    const control = viewLinksSection(before.html);
    await expireViewLink(expiring);
    const del = await answer(
      await callRoute('viewLink', 'DELETE', `/api/view-links/${revoking}`, { id: revoking }, {
        headers: { cookie: await sessionCookie(one.userId), origin: new URL(APP).origin },
      })
    );
    const after = await settings(one.userId);
    const now = viewLinksSection(after.html);
    await one.close();
    await two.close();

    const live = {
      place: [[true, true, false]],
      item: [[true, true, false]],
      search: [[true, true, false]],
      activity: [[true, false]],
      stranger: 0,
    };
    expect({ status: before.status, found: control.found, ...describeRows(control.rows) }).toEqual({
      status: 200,
      found: true,
      count: 6,
      ...live,
      drill: 1,
      cabin: 1,
    });
    expect({ del: del.status, status: after.status, ...describeRows(now.rows) }).toEqual({
      del: 200,
      status: 200,
      count: 4,
      ...live,
      drill: 0,
      cabin: 0,
    });
  });
});

describe('R17 a capture link whose target was deleted after it was made', () => {
  const itemFiles = (itemId: string) =>
    withTestSql(async (sql) => (await sql<{ n: number }[]>`select count(*)::int as n from item_files where item_id = ${itemId}`)[0].n);
  const placeCaptures = (placeId: string) =>
    withTestSql(async (sql) => (await sql<{ n: number }[]>`select count(*)::int as n from captures where place_id = ${placeId}`)[0].n);
  const photo = () => [{ bytes: PNG, type: 'image/png', name: 'gone.png' }];

  test('R17 R2 an item target: the screen and the upload 404; nothing written', async () => {
    const agent = await InprocAgent.connect();
    const w = await seed(agent, ' lg');
    const [item] = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Vanishing lg', placeId: w.bin3.id }] })).items;
    const token = tokenOf((await agent.ok<CaptureLinkOut>('create_capture_link', { itemId: item.id })).url);
    const screen = await capturePage(token);
    const control = { screen: screen.status, named: screen.text.includes('Vanishing lg'), upload: accepted((await uploadInproc(token, photo())).status) };
    await agent.ok('delete_item', { itemId: item.id });
    const before = { files: await itemFiles(item.id), changes: (await allHistory(agent)).map((c) => c.changeId) };
    const gone = { screen: (await capturePage(token)).status, upload: (await uploadInproc(token, photo())).status };
    const after = { files: await itemFiles(item.id), changes: (await allHistory(agent)).map((c) => c.changeId) };
    await agent.close();
    expect({ control, gone, unchanged: JSON.stringify(after) === JSON.stringify(before) }).toEqual({
      control: { screen: 200, named: true, upload: true },
      gone: { screen: 404, upload: 404 },
      unchanged: true,
    });
  });

  test('R17 R2 a place target: the screen and the upload 404; nothing written', async () => {
    const agent = await InprocAgent.connect();
    const w = await seed(agent, ' lg2');
    const box = async (name: string) =>
      (await agent.ok<{ place: PlaceOut }>('create_place', { kind: 'container', name, parentId: w.garage.id })).place;
    const doomed = await box('Doomed box lg2');
    const twin = await box('Twin box lg2');
    const token = tokenOf((await agent.ok<CaptureLinkOut>('create_capture_link', { placeId: doomed.id })).url);
    const twinToken = tokenOf((await agent.ok<CaptureLinkOut>('create_capture_link', { placeId: twin.id })).url);
    const screen = await capturePage(token);
    // The twin proves a place link of the same shape accepts an upload; the doomed box stays empty so its
    // deletion cannot be refused for holding anything.
    const control = { screen: screen.status, named: screen.text.includes('Doomed box lg2'), twin: accepted((await uploadInproc(twinToken, photo())).status) };
    await agent.ok('delete_place', { placeId: doomed.id });
    const before = { captures: await placeCaptures(doomed.id), changes: (await allHistory(agent)).map((c) => c.changeId) };
    const gone = { screen: (await capturePage(token)).status, upload: (await uploadInproc(token, photo())).status };
    const after = { captures: await placeCaptures(doomed.id), changes: (await allHistory(agent)).map((c) => c.changeId) };
    await agent.close();
    expect({ control, gone, unchanged: JSON.stringify(after) === JSON.stringify(before), empty: after.captures }).toEqual({
      control: { screen: 200, named: true, twin: true },
      gone: { screen: 404, upload: 404 },
      unchanged: true,
      empty: 0,
    });
  });

  // inferred: a deleted target answers the identical 404 every other refused token gets (plan-w6.md, Web:
  // "identical for every cause").
  test('R17 R2 the 404 for a deleted target is the same as for an unknown token', async () => {
    const agent = await InprocAgent.connect();
    const w = await seed(agent, ' lg3');
    const [item] = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Same lg3', placeId: w.bin3.id }] })).items;
    const token = tokenOf((await agent.ok<CaptureLinkOut>('create_capture_link', { itemId: item.id })).url);
    await agent.ok('delete_item', { itemId: item.id });
    const gone = await uploadInproc(token, photo());
    const unknown = await uploadInproc(`cl_${'A'.repeat(43)}`, photo());
    await agent.close();
    expect({ gone: gone.status, unknown: unknown.status, same: gone.text === unknown.text }).toEqual({ gone: 404, unknown: 404, same: true });
  });
});
