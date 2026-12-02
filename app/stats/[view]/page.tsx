"use client";

import { useParams } from "next/navigation";
import { useMemo } from "react";
import { filterSessions } from "@/lib/stats";
import { Back, useApp, useGuests } from "@/components/app";
import { ActivityCard, ChampionsCard, RecordsCard, TrendCard, useGran } from "@/components/sections";

const VIEWS = ["trend", "activity", "champions", "records"];

export default function StatsView() {
  const { view } = useParams<{ view: string }>();
  const { data } = useApp();
  const [guests, guestBox] = useGuests();
  const [g, toggle] = useGran();
  const all = useMemo(() => filterSessions(data!, null, guests), [data, guests]);

  return (
    <>
      <div className="row spread" style={{ marginBottom: 10 }}>
        <Back href="/stats">Stats</Back>
        {guestBox}
      </div>
      {view !== "records" && VIEWS.includes(view) && toggle}
      {view === "trend" && <TrendCard g={g} />}
      {view === "activity" && <ActivityCard g={g} />}
      {view === "champions" && <ChampionsCard g={g} />}
      {view === "records" && <RecordsCard sessions={all} />}
      {!VIEWS.includes(view) && <div className="card empty">Nothing here.</div>}
    </>
  );
}
