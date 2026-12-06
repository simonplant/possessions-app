import { Session } from '../../support/client';
import { Agent, PDF_B64, PNG_B64, allHistory, type ChangeOut, type ItemOut } from '../../support/mcp';
import { page } from '../../support/web';

// plan-w5.md, Item (R13): the item's history is getHistory({ itemId }), every change of that item, file
// attachments included; get_history({ itemId }) over MCP is the same list. A file attached to another
// item belongs to that item's history only. The other item gets a receipt, so the two summaries differ
// even when a summary does not name its item.

test('R13 attach_file shows in get_history({ itemId }) and the item page; another item’s attachment does not', async () => {
  const user = await Session.newUser();
  const a = await Agent.connect(user);
  const [mine, other] = (
    await a.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Photo tripod' }, { name: 'Receipt blender' }] })
  ).items;
  const photo = await a.ok<{ changeId: string }>('attach_file', {
    itemId: mine.id,
    kind: 'photo',
    base64: PNG_B64,
    mimeType: 'image/png',
  });
  const receipt = await a.ok<{ changeId: string }>('attach_file', {
    itemId: other.id,
    kind: 'receipt',
    base64: PDF_B64,
    mimeType: 'application/pdf',
  });
  const history = await allHistory(a, { itemId: mine.id });
  const all = await allHistory(a);
  await a.close();

  const ids = history.map((c) => c.changeId);
  expect({ photo: ids.includes(photo.changeId), receipt: ids.includes(receipt.changeId) }).toEqual({
    photo: true,
    receipt: false,
  });

  const summary = (id: string) => String((all.find((c) => c.changeId === id) as ChangeOut).summary);
  const photoSummary = summary(photo.changeId);
  const receiptSummary = summary(receipt.changeId);
  expect({
    photo: /^Attached photo/i.test(photoSummary),
    distinct: !photoSummary.includes(receiptSummary) && !receiptSummary.includes(photoSummary),
  }).toEqual({ photo: true, distinct: true });

  const p = await page(user, `/items/${mine.id}`);
  expect({
    status: p.status,
    photo: p.text.includes(photoSummary),
    receipt: p.text.includes(receiptSummary),
  }).toEqual({ status: 200, photo: true, receipt: false });
});
