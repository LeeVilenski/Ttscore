import { get, put, BlobPreconditionFailedError } from "@vercel/blob";
import type { Data } from "./types";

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

export async function readData(): Promise<{ data: Data; etag?: string }> {
  const res = await get(PATH, { access: "private", useCache: false });
  if (!res || res.statusCode !== 200) return { data: structuredClone(SEED) };
  const text = await new Response(res.stream).text();
  return { data: JSON.parse(text) as Data, etag: res.blob.etag };
}

/** Read-modify-write with an ETag check, retried if someone else saved at the same moment. */
export async function updateData(mutate: (d: Data) => void): Promise<Data> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, etag } = await readData();
    mutate(data);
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
      if (e instanceof BlobPreconditionFailedError) continue;
      throw e;
    }
  }
  throw new Error("Busy, please try again");
}

export function checkPin(pin: unknown): boolean {
  const expected = process.env.ADMIN_PIN;
  return !!expected && typeof pin === "string" && pin === expected;
}
