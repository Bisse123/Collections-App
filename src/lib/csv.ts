const DELIMITERS = [';', ',', '\t'] as const;

/**
 * Decodes bytes as strict UTF-8.
 * @param bytes The bytes to decode.
 * @returns The text, or null when the bytes are not valid UTF-8.
 */
function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Undoes "double encoding", where UTF-8 text was read as Latin-1 and saved as UTF-8 again, so
 * "ø" shows up as "Ã¸". Text is only changed when every character fits in one byte and those
 * bytes form valid UTF-8, which ordinary Latin-1 text practically never does.
 * @param text Decoded text.
 * @returns The repaired text, or the text unchanged when it is not double-encoded.
 */
function repairDoubleEncoding(text: string): string {
  let hasHighCharacters = false;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code > 0xff) {
      return text;
    }
    if (code >= 0x80) {
      hasHighCharacters = true;
    }
  }
  if (!hasHighCharacters) {
    return text;
  }
  return decodeUtf8(Uint8Array.from(text, (character) => character.charCodeAt(0))) ?? text;
}

/**
 * Turns a text file's bytes into text. Reads UTF-8 (with or without a byte order mark), falls back
 * to Windows-1252 for files that are not valid UTF-8, and repairs double-encoded UTF-8.
 * @param bytes The file's contents.
 * @returns The text, without a leading byte order mark.
 */
export function decodeText(bytes: Uint8Array): string {
  const decoded = decodeUtf8(bytes) ?? new TextDecoder('windows-1252').decode(bytes);
  return repairDoubleEncoding(decoded.replace(/^﻿/, '')).replace(/^﻿/, '');
}

/**
 * Guesses a CSV file's delimiter from its first line, ignoring anything inside quotes.
 * @param text The CSV text.
 * @returns Whichever of `;`, `,` and tab appears most often in the first line; `,` on a tie with
 * nothing found.
 */
export function detectDelimiter(text: string): string {
  const counts = new Map<string, number>(DELIMITERS.map((delimiter) => [delimiter, 0]));
  let quoted = false;
  for (const character of text) {
    if (character === '"') {
      quoted = !quoted;
    } else if (!quoted && (character === '\n' || character === '\r')) {
      break;
    } else if (!quoted && counts.has(character)) {
      counts.set(character, counts.get(character)! + 1);
    }
  }
  let best = ',';
  let bestCount = 0;
  for (const [delimiter, count] of counts) {
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Splits CSV text into rows of cells, following RFC 4180: cells may be wrapped in double quotes,
 * quoted cells may hold delimiters and line breaks, and `""` inside quotes is a literal quote.
 * Rows may end with `\r\n`, `\n` or `\r`.
 * @param text The CSV text.
 * @param delimiter The cell separator, usually from `detectDelimiter`.
 * @returns Every row, each an array of raw cell texts. A trailing line break does not add an empty
 * row. Rows can have different lengths.
 */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let index = 0;

  while (index < text.length) {
    const character = text[index];
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 2;
          continue;
        }
        quoted = false;
      } else {
        cell += character;
      }
      index += 1;
      continue;
    }
    if (character === '"' && cell === '') {
      quoted = true;
    } else if (character === delimiter) {
      row.push(cell);
      cell = '';
    } else if (character === '\n' || character === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (character === '\r' && text[index + 1] === '\n') {
        index += 1;
      }
    } else {
      cell += character;
    }
    index += 1;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
