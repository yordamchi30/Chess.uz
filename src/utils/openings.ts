interface OpeningEntry {
  moves: string[];
  name: string;
}

const OPENINGS: OpeningEntry[] = [
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'], name: 'Sitsiliya himoyasi · Naydorf' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'], name: 'Sitsiliya himoyasi · Ajdar' },
  { moves: ['e4', 'c5', 'Nf3'], name: 'Sitsiliya himoyasi · Ochiq' },
  { moves: ['e4', 'c5'], name: 'Sitsiliya himoyasi' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], name: 'Ispancha partiya' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], name: 'Italyancha partiya · Jyuoko Piano' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], name: 'Ikki ot himoyasi' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], name: 'Italyancha partiya' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'], name: 'Shotlandcha partiya' },
  { moves: ['e4', 'e5', 'Nf3', 'Nf6'], name: 'Ruscha partiya' },
  { moves: ['e4', 'e5', 'f4'], name: 'Shoh gambiti' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6'], name: 'Qirol piyodasi debyuti' },
  { moves: ['e4', 'e5'], name: 'Ochiq debyut' },
  { moves: ['e4', 'e6', 'd4', 'd5'], name: 'Fransuzcha himoya' },
  { moves: ['e4', 'e6'], name: 'Fransuzcha himoya' },
  { moves: ['e4', 'c6', 'd4', 'd5'], name: 'Karo-Kann himoyasi' },
  { moves: ['e4', 'c6'], name: 'Karo-Kann himoyasi' },
  { moves: ['e4', 'd5'], name: 'Skandinavcha himoya' },
  { moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'], name: 'Pirts himoyasi' },
  { moves: ['e4', 'g6'], name: 'Zamonaviy himoya' },
  { moves: ['d4', 'd5', 'c4', 'e6'], name: 'Rad etilgan qirolicha gambiti' },
  { moves: ['d4', 'd5', 'c4', 'c6'], name: 'Slavyancha himoya' },
  { moves: ['d4', 'd5', 'c4', 'dxc4'], name: 'Qabul qilingan qirolicha gambiti' },
  { moves: ['d4', 'd5', 'c4'], name: 'Qirolicha gambiti' },
  { moves: ['d4', 'd5', 'Bf4'], name: 'London tizimi' },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'], name: 'Qirol hind himoyasi' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'], name: 'Nimsovich himoyasi' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'g3'], name: 'Kataloncha debyut' },
  { moves: ['d4', 'Nf6', 'c4'], name: 'Hind himoyasi' },
  { moves: ['d4', 'f5'], name: 'Gollandcha himoya' },
  { moves: ['c4'], name: 'Inglizcha debyut' },
  { moves: ['Nf3'], name: 'Reti debyuti' },
];

export function detectOpening(sanHistory: string[]): string | null {
  if (sanHistory.length === 0) return null;
  let best: OpeningEntry | null = null;
  for (const entry of OPENINGS) {
    if (entry.moves.length > sanHistory.length) continue;
    let matches = true;
    for (let i = 0; i < entry.moves.length; i++) {
      if (sanHistory[i] !== entry.moves[i]) {
        matches = false;
        break;
      }
    }
    if (matches && (!best || entry.moves.length > best.moves.length)) {
      best = entry;
    }
  }
  return best ? best.name : null;
}
