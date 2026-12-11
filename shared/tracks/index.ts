import type { TrackDef } from '../types.js';
import track1 from './track1.json';
import track2 from './track2.json';
import track3 from './track3.json';
import track4 from './track4.json';
import track5 from './track5.json';

export const ALL_TRACKS: TrackDef[] = [
  track1 as unknown as TrackDef,
  track2 as unknown as TrackDef,
  track3 as unknown as TrackDef,
  track4 as unknown as TrackDef,
  track5 as unknown as TrackDef,
];

export function getTrackByIndex(idx: number): TrackDef {
  return ALL_TRACKS[idx % ALL_TRACKS.length];
}

export function getTrackById(id: string): TrackDef {
  return ALL_TRACKS.find((t) => t.id === id) ?? ALL_TRACKS[0];
}
