import { connection } from 'next/server';
import { Composer } from '@/components/Composer';
import { EntityList } from '@/components/EntityList';
import { EXAMPLES } from '@/lib/examples';
import { hasClaude, haClient } from '@/lib/server/ha';

export default async function Page() {
  await connection();
  const live = haClient().kind === 'live';
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-sm">
          <span className="font-semibold">HomeScribe</span>
          <span className="text-muted">{live ? 'Connected to your Home Assistant' : 'Demo home (set HA_URL and HA_TOKEN to connect yours)'}</span>
          <span className="text-muted">{hasClaude() ? 'Drafting with Claude' : 'Offline examples'}</span>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1fr_20rem]">
        <div>
          <h1 className="sr-only">Draft a Home Assistant automation</h1>
          <Composer examples={EXAMPLES.map((e) => e.request)} />
        </div>
        <aside>
          <EntityList />
        </aside>
      </main>
    </>
  );
}
