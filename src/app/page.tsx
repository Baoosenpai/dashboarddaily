import { connection } from 'next/server';
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';

export default async function HomePage() {
  await connection();
  return <CornerHudRoot />;
}
