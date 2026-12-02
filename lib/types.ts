/** hidden: a removed guest who has results — kept so old matches still show their name and stay off the tables. */
export type Player = { id: string; name: string; guest?: boolean; hidden?: boolean };

/** One matchup with its final score, e.g. Ed v Ryan 5–4. Doubles sides have 2 players. */
export type Match = {
  a: string[];
  b: string[];
  sa: number; // games won by side A
  sb: number; // games won by side B
  ba?: number; // bagels (11–0 games) won by side A
  bb?: number; // bagels won by side B
};

export type Format = "singles" | "threeway" | "doubles" | "custom";

export type Session = {
  id: string;
  date: string; // YYYY-MM-DD
  format: Format;
  players: string[];
  matches: Match[];
  createdAt: string;
};

export type Data = { players: Player[]; sessions: Session[] };

export const FORMAT_LABEL: Record<Format, string> = {
  singles: "Singles",
  threeway: "3-way",
  doubles: "Doubles",
  custom: "Custom",
};
