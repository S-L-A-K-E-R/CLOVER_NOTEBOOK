import { memo, useContext } from "react";
import {
  bounds,
  header,
  maxRows,
  output,
  routes,
  row,
  type Box,
  type Card,
  type Diagram,
} from "../../codeMap/layout";
import type { MapSymbol, SymbolKind } from "../../codeMap/model";
import type { Palette } from "../../themes";
import { download } from "../common";
import { ThemePalette } from "../useTheme";

export const ink: Record<SymbolKind, keyof Palette> = {
  Function: "fn",
  Lambda: "fn",
  Prototype: "fn",
  Cell: "accent",
  Global: "keyword",
  Field: "keyword",
  Parameter: "type",
  Local: "string",
  Macro: "meta",
  External: "number",
  Ambiguous: "warn",
  Indirect: "number",
};
export const caption = (symbol: MapSymbol) =>
  symbol.kind === "Function" && symbol.name === "main"
    ? "Entry point"
    : symbol.kind;

const mono = '"JetBrains Mono", Consolas, monospace';
const short = (text: string, length: number) =>
  text.length > length ? text.slice(0, length - 1) + "…" : text;

export function viewBox(box: Box) {
  return [box.x, box.y, box.width, box.height].join(" ");
}

const titleHeight = 44;
export function Paper({ frame, title }: { frame: Box; title: string }) {
  const colors = useContext(ThemePalette);
  const right = frame.x + frame.width;
  return (
    <g className="map-paper" fontFamily="Inter, Arial, sans-serif">
      <rect
        x={frame.x}
        y={frame.y - titleHeight}
        width={frame.width}
        height={frame.height + titleHeight}
        fill={colors.bg}
      />
      <text
        x={frame.x + 24}
        y={frame.y - 14}
        fill={colors.fg}
        fontSize={14}
        fontWeight={650}
      >
        {short(title, Math.floor((frame.width - 217) / 10))}
      </text>
      <g
        transform={"translate(" + (right - 173) + " " + (frame.y - 18) + ")"}
        fill={colors.soft}
        fontSize={12}
      >
        <path d="M0 0 H22" stroke={colors.accent} strokeWidth={2} />
        <text x={29} y={4}>
          Calls
        </text>
        <path
          d="M80 0 H102"
          stroke={colors.keyword}
          strokeWidth={2}
          strokeDasharray="5 4"
        />
        <text x={109} y={4}>
          Uses
        </text>
      </g>
      <path
        d={"M" + frame.x + " " + frame.y + " H" + right}
        stroke={colors.edge}
      />
    </g>
  );
}

// Serialize only this diagram. React created all text nodes, and the drawing
// contains no foreignObject, remote assets, scripts or embedded source files.
export function saveSvg(svg: SVGSVGElement, diagram: Diagram, name: string) {
  const box = bounds(diagram.cards);
  box.y -= titleHeight;
  box.height += titleHeight;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.removeAttribute("style");
  copy.setAttribute("role", "img");
  copy.setAttribute("aria-label", name + " · Code map");
  copy.querySelector("desc")!.textContent =
    "Solid arrows show calls. Dashed arrows show references. Counts show source sites.";
  copy.setAttribute("viewBox", viewBox(box));
  copy.setAttribute("width", String(Math.ceil(box.width)));
  copy.setAttribute("height", String(Math.ceil(box.height)));
  for (const node of copy.querySelectorAll("[role=button]")) {
    node.removeAttribute("tabindex");
    node.removeAttribute("aria-pressed");
    node.removeAttribute("role");
  }
  // Source may include control characters which cannot appear in XML 1.0.
  const content = new XMLSerializer()
    .serializeToString(copy)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "\ufffd");
  download(
    name + ".map.svg",
    new Blob([content], { type: "image/svg+xml;charset=utf-8" }),
  );
}

function Block({
  card,
  selected,
  variables,
}: {
  card: Card;
  selected: number;
  variables: boolean;
}) {
  const colors = useContext(ThemePalette);
  const { symbol, width, height } = card;
  const active =
    selected === symbol.id || card.variables.some((v) => v.id === selected);
  const color =
    caption(symbol) === "Entry point"
      ? colors.accent
      : colors[ink[symbol.kind]];
  const rows = variables ? card.variables.slice(0, maxRows) : [];
  if (active && variables && card.variables.length > maxRows) {
    const match = card.variables.find((v) => v.id === selected);
    if (match && !rows.includes(match)) rows[maxRows - 1] = match;
  }
  const result = variables ? output(symbol) : undefined;
  const fn = [
    "Function",
    "Lambda",
    "Prototype",
    "External",
    "Ambiguous",
    "Indirect",
  ].includes(symbol.kind);
  const label =
    symbol.kind === "Cell" ? symbol.name : symbol.kind + " " + symbol.name;
  return (
    <g
      transform={`translate(${card.x} ${card.y})`}
      data-card={symbol.id}
      data-active={active}
    >
      {active && (
        <rect
          x={-4}
          y={-4}
          width={width + 8}
          height={height + 8}
          rx={14}
          fill={colors.shade}
        />
      )}
      <rect
        className="map-outline"
        width={width}
        height={height}
        rx={10}
        fill={colors.panel}
        stroke={active ? colors.accent : colors.line}
        strokeWidth={active ? 2 : 1.5}
      />
      <g
        role="button"
        aria-label={symbol.owner !== undefined ? "Pinned " + label : label}
        aria-pressed={selected === symbol.id}
        tabIndex={0}
        data-symbol={symbol.id}
      >
        <title>{symbol.declaration}</title>
        <rect
          width={width}
          height={rows.length || result ? header : height}
          fill="transparent"
        />
        <rect
          x={15}
          y={16}
          width={8}
          height={8}
          rx={symbol.kind === "Global" ? 1 : 4}
          fill={color}
        />
        <text
          x={31}
          y={24}
          fontSize={10.5}
          fontWeight={650}
          letterSpacing={1}
          fill={color}
        >
          {caption(symbol).toUpperCase()}
        </text>
        {symbol.site && (
          <text
            x={width - 14}
            y={24}
            fill={colors.muted}
            textAnchor="end"
            fontSize={11}
            fontFamily={mono}
          >
            L{symbol.site.line}
          </text>
        )}
        <text
          x={14}
          y={51}
          fontFamily={mono}
          fontWeight="bold"
          fontSize={16}
          fill={colors.fg}
        >
          {short(symbol.name, fn ? 22 : 24)}
          {fn ? "()" : ""}
        </text>
        {height > header && (
          <path d={`M1 ${header} H${width - 1}`} stroke={colors.edge} />
        )}
        {height > header && !rows.length && !result && (
          <text
            x={14}
            y={header + 22}
            fontSize={12}
            fontFamily={mono}
            fill={colors.soft}
          >
            {short(symbol.declaration, 32)}
          </text>
        )}
      </g>
      {rows.length > 0 && card.variables.length > maxRows && (
        <text
          data-symbol={symbol.id}
          x={14}
          y={height - 15 - (result ? row : 0)}
          fill={colors.muted}
          fontSize={12}
        >
          + {card.variables.length - maxRows} more in details
        </text>
      )}
      {result && (
        <g data-symbol={symbol.id}>
          <title>{result}</title>
          <text
            x={14}
            y={height - 15}
            fill={colors.keyword}
            fontWeight={620}
            fontSize={10}
          >
            OUT
          </text>
          <text
            x={49}
            y={height - 15}
            fill={colors.code}
            fontFamily={mono}
            fontSize={12}
          >
            {short(result, 27)}
          </text>
        </g>
      )}
      {rows.map((v, i) => (
        <g
          key={v.id}
          transform={`translate(0 ${header + 6 + i * row})`}
          data-symbol={v.id}
          role="button"
          aria-pressed={selected === v.id}
          aria-label={v.kind + " " + v.name}
          tabIndex={-1}
        >
          <title>{v.declaration}</title>
          <rect
            x={6}
            width={width - 12}
            height={row}
            rx={4}
            fill={selected === v.id ? colors.shade : "transparent"}
          />
          <text
            x={14}
            y={17}
            fill={colors[ink[v.kind]]}
            fontWeight={620}
            fontSize={10}
          >
            {v.kind === "Parameter" ? "IN" : "VAR"}
          </text>
          <text
            x={49}
            y={17}
            fill={selected === v.id ? colors.accent : colors.code}
            fontFamily={mono}
            fontSize={12}
          >
            {short(v.declaration, 27)}
          </text>
        </g>
      ))}
    </g>
  );
}

// Viewport changes only update the outer SVG. The same vector drawing, with
// resolved theme colors, is also the standalone download.
export const Drawing = memo(function Drawing({
  diagram,
  selected,
  variables,
}: {
  diagram: Diagram;
  selected: MapSymbol;
  variables: boolean;
}) {
  const colors = useContext(ThemePalette);
  const current = diagram.cards.has(selected.id) ? selected.id : selected.owner;
  return (
    <g fontFamily="Inter, Arial, sans-serif">
      <defs>
        {[
          ["call", colors.accent],
          ["use", colors.keyword],
        ].map(([id, color]) => (
          <marker
            key={id}
            id={"map-" + id}
            viewBox="0 0 10 10"
            markerWidth={6}
            markerHeight={6}
            refX={8}
            refY={5}
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
          </marker>
        ))}
      </defs>
      {routes(diagram).map(({ edge, path, badge }) => {
        const color = edge.call ? colors.accent : colors.keyword;
        const active = edge.from === current || edge.to === current;
        return (
          <g
            key={edge.from + "-" + edge.to + "-" + edge.call}
            opacity={active ? 1 : 0.65}
          >
            <title>
              {diagram.cards.get(edge.from)!.symbol.name}{" "}
              {edge.call ? "calls" : "uses"}{" "}
              {diagram.cards.get(edge.to)!.symbol.name} · {edge.count}{" "}
              {edge.count === 1 ? "site" : "sites"}
            </title>
            <path
              d={path}
              fill="none"
              stroke={color}
              strokeWidth={active ? 2 : 1.6}
              strokeDasharray={edge.call ? undefined : "5 4"}
              markerEnd={edge.call ? "url(#map-call)" : "url(#map-use)"}
            />
            {badge && edge.count > 1 && (
              <g transform={`translate(${badge.x} ${badge.y})`}>
                <rect
                  x={-17}
                  y={-10}
                  width={34}
                  height={20}
                  rx={6}
                  fill={colors.panel}
                  stroke={colors.line}
                />
                <text textAnchor="middle" y={4} fill={color} fontSize={11}>
                  {edge.count > 999 ? "999+" : "×" + edge.count}
                </text>
              </g>
            )}
          </g>
        );
      })}
      {[...diagram.cards.values()].map((card) => (
        <Block
          key={card.symbol.id}
          card={card}
          selected={selected.id}
          variables={variables}
        />
      ))}
    </g>
  );
});
