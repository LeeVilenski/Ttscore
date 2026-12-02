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

// Without a Blob token (local dev), keep data in a local JSON file instead.
const LOCAL = !process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL_FILE = ".data.json";

export async function readData(): Promise<{ data: Data; etag?: string }> {
  if (LOCAL) {
    const fs = await import("node:fs/promises");
    const text = await fs.readFile(LOCAL_FILE, "utf8").catch(() => null);
    return { data: text ? (JSON.parse(text) as Data) : structuredClone(SEED) };
  }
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
      if (e instanceof BlobPreconditionFailedError) continue;
      throw e;
    }
  }
  throw new Error("Busy, please try again");
}
