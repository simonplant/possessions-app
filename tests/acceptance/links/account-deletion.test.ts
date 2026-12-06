import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { PASSWORD, Session } from '../../support/client';
import { Agent, seed } from '../../support/mcp';
import {
  captureRows,
  jpeg,
  linkRowCounts,
  photoForm,
  png,
  tokenOf,
  type CaptureLinkOut,
  type ViewLinkOut,
} from '../../support/links';
import { appOrigin, page, userIdOf } from '../../support/web';

// plan-w6.md, Web ("Account deletion cascades the three tables and deletes capture blobs"; Tests: Account):
// deleting the account removes view links, capture links and captures, rows and blobs; its tokens 404.

const storageRoot = () => {
  const root = process.env.E2E_STORAGE_PATH;
  if (!root) throw new Error('E2E_STORAGE_PATH unset: run through jest.e2e.config.mjs');
  return root;
};

test('R13 R17 account deletion removes view links, capture links and captures, rows and blobs', async () => {
  const user = await Session.newUser();
  const userId = (await userIdOf(user.email)) as string;
  const a = await Agent.connect(user);
  const s = await seed(a, ' del');
  const view = tokenOf((await a.ok<ViewLinkOut>('get_view_link', { view: 'place', id: s.home.id })).url);
  const capture = tokenOf((await a.ok<CaptureLinkOut>('create_capture_link', { placeId: s.bin3.id })).url);
  await a.close();
  const up = await new Session().fetch(`/api/capture/${capture}`, {
    method: 'POST',
    headers: { origin: appOrigin() },
    body: photoForm([
      { bytes: await png(), type: 'image/png', name: 'a.png' },
      { bytes: await jpeg(), type: 'image/jpeg', name: 'b.jpg' },
    ]),
  });
  await up.arrayBuffer();

  // inferred: the local storage provider keeps a key at <LOCAL_STORAGE_PATH>/<key>.
  const keys = (await captureRows(userId)).flatMap((r) => [r.storage_key, r.thumbnail_key]).filter((k): k is string => !!k);
  const blobs = keys.map((k) => join(storageRoot(), k));
  expect({
    upload: up.ok,
    rows: await linkRowCounts(userId),
    // Two storage keys, plus a thumbnail key per capture where one was made.
    blobs: blobs.length >= 2,
    stored: blobs.every((p) => existsSync(p)),
    view: (await page(new Session(), `/v/${view}`)).status,
  }).toEqual({ upload: true, rows: { view_links: 1, capture_links: 1, captures: 2 }, blobs: true, stored: true, view: 200 });

  const res = await user.json('/api/auth/delete-account', 'POST', { confirmation: 'DELETE', password: PASSWORD });
  await res.arrayBuffer();
  expect({
    status: res.status,
    rows: await linkRowCounts(userId),
    remaining: blobs.filter((p) => existsSync(p)),
    view: (await page(new Session(), `/v/${view}`)).status,
    capture: (await page(new Session(), `/capture/${capture}`)).status,
  }).toEqual({ status: 200, rows: { view_links: 0, capture_links: 0, captures: 0 }, remaining: [], view: 404, capture: 404 });
});
