"use client";
import Link from "next/link";
import { Badge, Button, Empty, PageHeader, Panel } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import { KEYS, useLocalStore, type Notice } from "@/lib/store";

export default function Notifications() {
  const [list, setList] = useLocalStore<Notice[]>(KEYS.notices, []);
  const unread = list.filter((n) => !n.read).length;
  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" sub="In-app only. Generated in this browser from indexed data (price/volume/liquidity alerts, new launches, large trades, tracked wallets, copy signals). Transaction status is shown live on each action." action={<div className="flex gap-2"><Button size="sm" disabled={!unread} onClick={() => setList(list.map((n) => ({ ...n, read: true })))}>Mark all read</Button><Button size="sm" variant="ghost" disabled={!list.length} onClick={() => setList([])}>Clear</Button></div>} />
      <Panel pad={false}>
        {!list.length ? <Empty title="No notifications yet">Add alerts on the Watchlist page, track wallets, or keep this tab open to be told about new launches.</Empty> : (
          <ul className="divide-y divide-line">
            {list.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-4 px-5 py-4">
                <div>
                  <div className="flex items-center gap-2 text-[13px] font-medium">{!n.read && <span className="h-1.5 w-1.5 rounded-full bg-up" />}{n.title}<Badge>{n.kind.replace(/_/g, " ")}</Badge></div>
                  {n.body && <p className="mt-1 text-[12px] text-muted">{n.body}</p>}
                  <div className="mono mt-1 text-[11px] text-faint">{timeAgo(n.ts)}</div>
                </div>
                <div className="flex gap-2">
                  {n.href && <Link className="btn btn-sm" href={n.href} onClick={() => setList(list.map((x) => (x.id === n.id ? { ...x, read: true } : x)))}>Open</Link>}
                  {!n.read && <Button size="sm" variant="ghost" onClick={() => setList(list.map((x) => (x.id === n.id ? { ...x, read: true } : x)))}>Read</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
