export type Player = { id: string; name: string; guest?: boolean };

export type Side = "a" | "b";

export type Game = {
  a: string[]; // player ids on side A (1 for singles, 2 for doubles)
  b: string[];
  w: Side; // winning side
  bagel?: boolean; // won 11–0
};

export type Format = "singles" | "threeway" | "doubles" | "custom";

export type Session = {
  id: string;
  date: string; // YYYY-MM-DD
  format: Format;
  players: string[];
  games: Game[];
  createdAt: string;
};

export type Data = { players: Player[]; sessions: Session[] };

export const FORMAT_LABEL: Record<Format, string> = {
  singles: "Singles",
  threeway: "3-way",
  doubles: "Doubles",
  custom: "Custom",
};
