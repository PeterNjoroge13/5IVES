/** Takes out anything that could point to a person before a crash is reported. */
export const scrub = (text: string, max: number): string =>
  text
    .replace(/data:[^\s"')]+/g, '[picture]')
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[^\s@"'<>()]+/g, '[email]')
    // IDs, invite codes and tokens are long and have no spaces. File names keep their dots and slashes.
    .replace(/\b(?=[\w-]*\d)[\w-]{20,}\b/g, '[id]')
    .slice(0, max);

/** "/friend/abc123" as "/friend". What comes after the first part is usually somebody's ID. */
export const placeOf = (path: string): string => `/${path.split(/[/?#]/).filter(Boolean)[0] ?? ''}`;
