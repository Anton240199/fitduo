export interface UiText {
  file: string;
  line: number;
  text: string;
}
export interface TextIssue extends UiText {
  cat: string;
  msg: string;
}
export const RULES: [string, RegExp, string][];
export const ALLOW: [string, RegExp][];
export function collectTexts(root?: string, dirs?: string[]): UiText[];
export function findIssues(texts: UiText[]): TextIssue[];
