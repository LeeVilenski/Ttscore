import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from "@vercel/blob";
import type { Data, Match, Session } from "./types";

type OldGame = { a: string[]; b: string[]; w: "a" | "b"; bagel?: boolean };

/** Convert sessions saved by the first version (one entry per game) into final scores. */
function migrate(data: Data): Data {
  data.sessions = data.sessions.map((s) => {
    const old = (s as Session & { games?: OldGame[] }).games;
    if (s.matches || !old) return s;
    const byKey = new Map<string, Match>();
    for (const g of old) {
      const key = `${g.a.join("+")}|${g.b.join("+")}`;
      const m = byKey.get(key) ?? { a: g.a, b: g.b, sa: 0, sb: 0 };
      if (g.w === "a") { m.sa++; if (g.bagel) m.ba = (m.ba ?? 0) + 1; }
      else { m.sb++; if (g.bagel) m.bb = (m.bb ?? 0) + 1; }
      byKey.set(key, m);
    }
    const { games: _drop, ...rest } = s as Session & { games?: OldGame[] };
    return { ...rest, matches: [...byKey.values()] };
  });
  return data;
}

const PATH = "lunchtime-tt/data.json";

const SEED: Data = {
  players: [
    { id: "ed", name: "Ed" },
    { id: "ryan", name: "Ryan" },
    { id: "will", name: "Will" },
    { id: "lee", name: "Lee" },
  ],
  sessions: [],
};

// Without a Blob token (local dev), keep data in a local JSON file instead.
const LOCAL = !process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL_FILE = ".data.json";

export async function readData(): Promise<{ data: Data; etag?: string }> {
  if (LOCAL) {
    const fs = await import("node:fs/promises");
    const text = await fs.readFile(LOCAL_FILE, "utf8").catch(() => null);
    return { data: text ? migrate(JSON.parse(text) as Data) : structuredClone(SEED) };
  }
  // Take the ETag from the Blob API's metadata, not the download response: the download can be
  // served compressed with a weak ETag (W/"…") that never matches on put, so every save looked like a clash.
  // Reading it before the content is safe: if a save lands in between, our put is rejected and retried.
  let etag: string | undefined;
  try {
    etag = (await head(PATH)).etag;
  } catch (e) {
    if (!(e instanceof BlobNotFoundError)) throw e;
    return { data: structuredClone(SEED) };
  }
  const res = await get(PATH, { access: "private", useCache: false });
  if (!res || res.statusCode !== 200) return { data: structuredClone(SEED) };
  const text = await new Response(res.stream).text();
  return { data: migrate(JSON.parse(text) as Data), etag };
}

/** Read-modify-write with an ETag check, retried if someone else saved at the same moment. */
export async function updateData(mutate: (d: Data) => void): Promise<Data> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, etag } = await readData();
    mutate(data);
    if (LOCAL) {
      const fs = await import("node:fs/promises");
      await fs.writeFile(LOCAL_FILE, JSON.stringify(data, null, 2));
      return data;
    }
    try {
      await put(PATH, JSON.stringify(data), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: true,
        ...(etag ? { ifMatch: etag } : {}),
      });
      return data;
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) {
        console.warn(`Blob save clashed (attempt ${attempt + 1}), retrying`);
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
        continue;
      }
      throw e;
    }
  }
  throw new Error("Busy, please try again");
}
