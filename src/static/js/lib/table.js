import { escapeHtml } from "/js/ui.js";

const markdownCell = (value) => String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");

export function toMarkdown(header, rows, aligns = []) {
  const table = [header, ...rows].map((row) => header.map((_, i) => markdownCell(row[i])));
  const widths = header.map((_, i) => Math.max(3, ...table.map((row) => row[i].length)));
  const line = (row) => `| ${row.map((cell, i) => cell.padEnd(widths[i])).join(" | ")} |`;
  const rule = widths.map((width, i) => {
    const align = aligns[i] ?? "left";
    if (align === "center") return `:${"-".repeat(width - 2)}:`;
    if (align === "right") return `${"-".repeat(width - 1)}:`;
    return "-".repeat(width);
  });
  return [line(table[0]), `| ${rule.join(" | ")} |`, ...table.slice(1).map(line)].join("\n");
}

export function toHtml(header, rows) {
  const cells = (row, tag) => header.map((_, i) => `<${tag}>${escapeHtml(row[i] ?? "")}</${tag}>`).join("");
  return `<table>\n<thead>\n<tr>${cells(header, "th")}</tr>\n</thead>\n<tbody>\n${rows.map((row) => `<tr>${cells(row, "td")}</tr>`).join("\n")}\n</tbody>\n</table>\n`;
}
