import { PlaceScreen } from '@/components/inventory/PlaceScreen';
import { param, screenUserId, type SearchParams } from '@/lib/screen';

export default async function AreaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; areaId: string }>;
  searchParams: SearchParams;
}) {
  const userId = await screenUserId();
  const [{ id, areaId }, sp] = await Promise.all([params, searchParams]);
  return (
    <PlaceScreen
      userId={userId}
      id={areaId}
      kind="area"
      locationId={id}
      q={param(sp.q)?.trim()}
      cursor={param(sp.cursor)}
    />
  );
}
