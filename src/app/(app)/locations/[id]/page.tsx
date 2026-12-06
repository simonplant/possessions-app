import { PlaceScreen } from '@/components/inventory/PlaceScreen';
import { param, screenUserId, type SearchParams } from '@/lib/screen';

export default async function LocationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const userId = await screenUserId();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  return (
    <PlaceScreen
      userId={userId}
      id={id}
      kind="location"
      q={param(sp.q)?.trim()}
      cursor={param(sp.cursor)}
    />
  );
}
