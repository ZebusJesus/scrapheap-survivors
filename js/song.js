// "Scrap Metal Shuffle": the game's soundtrack, written as data.
//
// The song is built from SECTIONS. Each section has 4 bars, and each bar is
// 16 steps (16th notes). In a melody:
//   "E5"  start a note (letter, optional #, octave number)
//   "-"   keep holding the note before
//   "."   silence
// The bass line, the arpeggio and the drums are generated from each bar's
// chord, so to change the harmony you only edit the chord names.
//
// At the bottom, compileSong() turns all this into one list per instrument
// with an entry for every step of the whole song, which music.js plays.

const TEMPO = 132; // beats per minute

const CHORDS = {
  Am: ["A", "C", "E"],
  F: ["F", "A", "C"],
  C: ["C", "E", "G"],
  G: ["G", "B", "D"],
  Dm: ["D", "F", "A"],
  E: ["E", "G#", "B"],
};

// Drum patterns: x = hit, . = nothing. One string per drum, one character
// per step. `fill` replaces the snare in a section's last bar.
const GROOVE = {
  kick:  "x.......x.x.....",
  snare: "....x.......x...",
  hat:   "x.x.x.x.x.x.x.x.",
};
const DRIVING = {
  kick:  "x..x..x...x..x..",
  snare: "....x.......x...",
  hat:   "x.xxx.xxx.xxx.xx",
};

const SECTIONS = {
  // The main tune: cheerful, but a bit rusty.
  A: {
    chords: ["Am", "F", "C", "G"],
    melody: [
      "E5 - - . A5 - G5 - E5 - - - C5 - D5 -",
      "C5 - - . A4 - C5 - F5 - - - E5 - C5 -",
      "E5 - - . G5 - E5 - C5 - D5 - E5 - G5 -",
      "D5 - - - - - B4 - D5 - - - G4 - - -",
    ],
    drums: GROOVE,
  },
  // The same chords, with the tune climbing higher.
  A2: {
    chords: ["Am", "F", "C", "G"],
    melody: [
      "E5 - - . A5 - B5 - C6 - - - B5 - A5 -",
      "A5 - - . F5 - A5 - C6 - - - A5 - F5 -",
      "G5 - E5 - G5 - C6 - B5 - G5 - E5 - D5 -",
      "D5 - - - B4 - D5 - G5 - - - - - . .",
    ],
    drums: { ...GROOVE, fill: "....x...x.x.xxxx" },
  },
  // The bridge: choppier notes, busier drums, building tension on E.
  B: {
    chords: ["Dm", "Am", "E", "E"],
    melody: [
      "F5 . F5 . A5 . F5 . D5 . D5 . F5 . A5 .",
      "E5 . E5 . A5 . E5 . C5 . C5 . E5 . A5 .",
      "G#5 - - - B5 - - - E5 - - - G#5 - B5 -",
      "B5 - - - - - - - G#5 - E5 - D5 - B4 -",
    ],
    drums: { ...DRIVING, fill: "....x.x.x.xxxxxx" },
  },
};

const ORDER = ["A", "A2", "B", "A"];

// --- Turning the song into notes --------------------------------------------

const NOTE_INDEX = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };

// "A4" -> 440 Hz. Each semitone multiplies the frequency by the 12th root
// of 2, so 12 semitones (an octave) doubles it.
function frequency(name, octave) {
  const midi = (octave + 1) * 12 + NOTE_INDEX[name];
  return 440 * 2 ** ((midi - 69) / 12);
}

function parseNote(token) {
  const match = /^([A-G]#?)(\d)$/.exec(token);
  if (!match) throw new Error(`Bad note "${token}"`);
  return frequency(match[1], Number(match[2]));
}

// Bass notes sit between E2 and D#3, the low, growly range.
function bassFrequency(name) {
  return frequency(name, NOTE_INDEX[name] < NOTE_INDEX.E ? 3 : 2);
}

function compileSong() {
  const lead = [];
  const bass = [];
  const arp = [];
  const drums = [];

  for (const id of ORDER) {
    const section = SECTIONS[id];
    section.chords.forEach((chordName, bar) => {
      const chord = CHORDS[chordName];
      const tokens = section.melody[bar].split(" ");
      if (tokens.length !== 16) throw new Error(`Section ${id} bar ${bar + 1} has ${tokens.length} steps`);
      const lastBar = bar === section.chords.length - 1;
      const snare = lastBar && section.drums.fill ? section.drums.fill : section.drums.snare;

      for (let s = 0; s < 16; s++) {
        // Lead: a note lasts for itself plus every "-" after it.
        const token = tokens[s];
        if (token !== "." && token !== "-") {
          let length = 1;
          while (tokens[s + length] === "-") length++;
          lead.push({ freq: parseNote(token), length });
        } else {
          lead.push(null);
        }

        // Bass: bouncy 8th notes on the chord's root, its octave and fifth.
        const BASS_PATTERN = ["root", "root", "octave", "root", "fifth", "root", "octave", "fifth"];
        if (s % 2 === 0) {
          const kind = BASS_PATTERN[s / 2];
          const name = kind === "fifth" ? chord[2] : chord[0];
          const freq = bassFrequency(name) * (kind === "octave" ? 2 : 1);
          bass.push({ freq, length: 1.5 });
        } else {
          bass.push(null);
        }

        // Arpeggio: race up and down the chord every 16th note.
        const ARP = [0, 1, 2, 3, 2, 1];
        const which = ARP[s % ARP.length];
        arp.push({ freq: which === 3 ? frequency(chord[0], 5) : frequency(chord[which], 4) });

        // Drums: k = kick, s = snare, h = hi-hat.
        let hits = "";
        if (section.drums.kick[s] === "x") hits += "k";
        if (snare[s] === "x") hits += "s";
        if (section.drums.hat[s] === "x") hits += "h";
        drums.push(hits);
      }
    });
  }
  return { tempo: TEMPO, steps: lead.length, tracks: { lead, bass, arp, drums } };
}

export const SONG = compileSong();
