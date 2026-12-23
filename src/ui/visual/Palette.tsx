import { useState } from "react";
import {
  Braces,
  CodeXml,
  GitBranch,
  GripVertical,
  Plus,
  Search,
  Variable,
  Waypoints,
} from "lucide-react";
import {
  choices,
  insertion,
  type Choice,
  type Frame,
} from "../../visual/actions";
import { named, type Group, type Index } from "../../visual/model";
import { toolsFor, valueTool } from "../../visual/palette";

export const dropType = "application/x-clover-block";

const icons = {
  File: Braces,
  Statements: CodeXml,
  Control: GitBranch,
  Values: Waypoints,
  Other: Plus,
  "In scope": Variable,
};

export function Palette({
  index,
  cpp,
  scope,
  frame,
  replace,
  add,
}: {
  index: Index;
  cpp: boolean;
  scope: Group;
  frame: Frame;
  replace?: string;
  add: (choice: Choice) => void;
}) {
  const [query, search] = useState("");
  const filter = query.trim().toLowerCase();
  const { variables, functions } = choices(
    index,
    scope,
    insertion(index, scope, frame.selected),
    replace,
  );
  const sections: {
    category: string;
    entries: { label: string; choice: Choice }[];
  }[] = toolsFor(
    scope.role === "file",
    cpp,
    index.owner.get(scope.id)?.kind === "Record",
  ).map(({ category, tools }) => ({
    category,
    entries: tools.map((tool) => ({ label: tool, choice: { tool } })),
  }));
  sections.unshift({
    category: "In scope",
    entries: [
      ...variables.map((node) => ({
        label: named(node),
        choice: { tool: "Reference" as const, binding: node.id },
      })),
      ...functions.map((node) => ({
        label: named(node) + "()",
        choice: { tool: "Function result" as const, binding: node.id },
      })),
    ],
  });
  const visible = sections
    .map(({ category, entries }) => ({
      category,
      entries: entries.filter(
        ({ label, choice }) =>
          (!replace || valueTool(choice.tool)) &&
          (label + " " + category).toLowerCase().includes(filter),
      ),
    }))
    .filter((section) => section.entries.length);
  return (
    <aside className="visual-tools" aria-label="Block palette">
      <label className="map-search">
        <Search />
        <input
          type="search"
          aria-label="Find a block"
          placeholder={replace ? "Find a value…" : "Find a block…"}
          value={query}
          onChange={(event) => search(event.target.value)}
        />
      </label>
      <div className="visual-scroll">
        {!visible.length && <p className="muted">No matching blocks</p>}
        {visible.map(({ category, entries }) => {
          const Icon = icons[category as keyof typeof icons];
          return (
            <section key={category} data-kind={category}>
              <h4>
                <Icon />
                {category}
              </h4>
              {entries.slice(0, 80).map(({ label, choice }) => (
                <button
                  key={choice.binding ?? choice.tool}
                  draggable
                  aria-label={"Add " + label}
                  title={"Add " + label}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "copy";
                    event.dataTransfer.setData(
                      dropType,
                      JSON.stringify(choice),
                    );
                  }}
                  onClick={() => {
                    add(choice);
                    search("");
                  }}
                >
                  <GripVertical />
                  <span>{label}</span>
                </button>
              ))}
              {entries.length > 80 && (
                <p className="muted">Search to narrow the list</p>
              )}
            </section>
          );
        })}
      </div>
    </aside>
  );
}
