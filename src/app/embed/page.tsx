import { connection } from 'next/server';
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';

export default async function EmbedPage() {
  await connection();
  return <CornerHudRoot mode="embed" />;
}
