/**
 * A small streaming CSV reader. It hands over one row at a time so that a row holding a password
 * can be dropped before the next one is read. Handles quoted commas, line breaks inside quotes,
 * doubled quotes, and any mix of line endings.
 */
export class CsvReader {
  private row: string[] = [];
  private cell = '';
  private quoted = false;
  /** The last character was a quote inside a quoted cell: either the end, or half of "". */
  private maybeEnd = false;
  private skipLineFeed = false;

  constructor(private readonly onRow: (cells: string[]) => void) {}

  write(text: string): void {
    for (const c of text) {
      if (this.skipLineFeed) {
        this.skipLineFeed = false;
        if (c === '\n') continue;
      }
      if (this.maybeEnd) {
        this.maybeEnd = false;
        if (c === '"') {
          this.cell += '"';
          continue;
        }
        this.quoted = false;
      } else if (this.quoted) {
        if (c === '"') this.maybeEnd = true;
        else this.cell += c;
        continue;
      }
      if (c === '"' && this.cell.trim() === '') {
        this.cell = '';
        this.quoted = true;
      } else if (c === ',') this.endCell();
      else if (c === '\n' || c === '\r') {
        this.endRow();
        this.skipLineFeed = c === '\r';
      } else this.cell += c;
    }
  }

  /** Returns false when the file stopped in the middle of a quoted cell. */
  end(): boolean {
    const complete = !this.quoted || this.maybeEnd;
    if (this.cell !== '' || this.row.length > 0) this.endRow();
    return complete;
  }

  private endCell(): void {
    this.row.push(this.cell);
    this.cell = '';
  }

  private endRow(): void {
    this.endCell();
    const row = this.row;
    this.row = [];
    if (row.some((cell) => cell.trim() !== '')) this.onRow(row);
  }
}
