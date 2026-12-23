import { useId, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Copy,
  CornerDownRight,
  Plus,
  Trash2,
  Unplug,
  Waypoints,
} from "lucide-react";
import { location, removeBlock, type Frame } from "../../visual/actions";
import { portKey, scopes, title } from "../../visual/board";
import {
  add,
  addElse,
  addValue,
  available,
  changeField,
  detach,
  duplicate,
  functionFor,
  indexDraft,
  move,
  removeValue,
  updateNode,
} from "../../visual/edit";
import { emit } from "../../visual/emit";
import {
  bodies,
  contains,
  fields,
  groups,
  inputs,
  isBody,
  named,
  operatorKinds,
  type Block,
  type Field,
  type Group,
  type Index,
} from "../../visual/model";
import { number, parameter, uniqueName } from "../../visual/palette";
import { IconButton } from "../common";

type Edit = (action: (base: Frame) => Frame, typing?: string) => void;

const types = [
  "int",
  "long",
  "unsigned",
  "float",
  "double",
  "char",
  "char *",
  "const char *",
  "size_t",
  "bool",
  "void",
];

function Property({
  node,
  field,
  label = field.label,
  index,
  change,
  blur,
}: {
  node: Block;
  field: Field;
  label?: string;
  index: Index;
  change: (value: string) => void;
  blur: () => void;
}) {
  const list = useId();
  const options =
    field.control === "type"
      ? types
      : ["Target", "Variable", "Function"].includes(field.label)
        ? [...available(index, node.id)]
            .filter(
              ([, target]) =>
                (target.kind === "Function") === (field.label === "Function"),
            )
            .map(([name]) => name)
        : [];
  const operators =
    field.label === "Step"
      ? operatorKinds.Change
      : operatorKinds[node.kind as keyof typeof operatorKinds];
  const control = {
    value: field.text,
    "aria-label": label,
    onBlur: blur,
    spellCheck: false,
    autoComplete: "off",
    onChange: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => change(event.target.value),
  };
  return (
    <label className="visual-property">
      <span>{label}</span>
      {field.control === "operator" && operators ? (
        <select {...control}>
          {[...new Set([...operators, field.text])].map((op) => (
            <option key={op}>{op}</option>
          ))}
        </select>
      ) : field.control === "code" || field.control === "text" ? (
        <textarea {...control} rows={field.control === "code" ? 5 : 2} />
      ) : (
        <input
          {...control}
          list={options.length ? list : undefined}
          placeholder={label === "Size" ? "Automatic" : undefined}
        />
      )}
      {options.length > 0 && (
        <datalist id={list}>
          {options.slice(0, 200).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </datalist>
      )}
    </label>
  );
}

export function Inspector({
  index,
  frame,
  selected: node,
  edit,
  select,
  open,
  port,
  pending,
  blur,
  indent,
}: {
  index: Index;
  frame: Frame;
  selected: Block;
  edit: Edit;
  select: (id: string) => void;
  open: (group: Group) => void;
  port: (key: string) => void;
  pending?: string;
  blur: () => void;
  indent: number;
}) {
  const { draft, scope } = frame;
  const [limit, show] = useState(24);
  const owner = index.owner.get(node.id);
  const start = index.owner.get(scope) === node;
  const free = draft.loose.some((item) => item.node.id === node.id);
  const list = index.listOf.get(node.id);
  const branches = bodies(node);
  const sockets = inputs(node);
  const params = groups(node).find((part) => part.role === "parameters");
  const definition = functionFor(index, node);
  const parameters =
    definition &&
    groups(definition).find((group) => group.role === "parameters")?.items;
  const collection = groups(node).find(
    (part) => part.role === "arguments" || part.role === "items",
  );
  const preview = emit(node, indent);
  const sequence = !start && list && isBody(list);
  const destinations = sequence
    ? scopes(index).filter(
        ({ list: other }) =>
          other.role === list.role &&
          other !== list &&
          !contains(index, node.id, other.id),
      )
    : [];
  function property(target: Block, field: Field, label?: string) {
    return (
      <Property
        key={field.label}
        {...{ node: target, field, label, index, blur }}
        change={(value) =>
          edit(
            (base) => ({
              ...frame,
              draft: changeField(base.draft, target.id, field.label, value),
            }),
            target.id + ":" + field.label,
          )
        }
      />
    );
  }
  function controls(target: Block, group: Group, label: string) {
    const at = group.items.indexOf(target);
    function shift(step: number) {
      edit(() => {
        const next = move(draft, target.id, group.id, at + step);
        return isBody(group)
          ? { draft: next, ...location(next, indexDraft(next), target.id) }
          : { ...frame, draft: next };
      });
    }
    return (
      <div className="visual-row">
        <IconButton
          label={"Move " + label + " up"}
          textLabel="Up"
          disabled={!at}
          onClick={() => shift(-1)}
        >
          <ArrowUp />
        </IconButton>
        <IconButton
          label={"Move " + label + " down"}
          textLabel="Down"
          disabled={at === group.items.length - 1}
          onClick={() => shift(1)}
        >
          <ArrowDown />
        </IconButton>
        <IconButton
          label={"Remove " + label}
          disabled={!!group.separator && group.items.length === 1}
          textLabel="Remove"
          onClick={() => edit(() => removeBlock(frame, index, target.id))}
        >
          <Trash2 />
        </IconButton>
      </div>
    );
  }
  const addItem = (group: Group, item: Block) =>
    edit(() => ({ ...frame, draft: add(draft, group.id, item) }));
  const extend = (fn: (block: Block) => Block) =>
    edit(() => ({ ...frame, draft: updateNode(draft, node.id, fn) }));
  return (
    <aside
      className="visual-inspector visual-scroll"
      aria-label="Block properties"
    >
      <div className="visual-heading">
        <div>
          <span>
            {start ? "Board" : free ? "Unconnected value" : node.kind}
            {node.line && " · L" + node.line}
          </span>
          <h3>
            {start && node.kind === "Program"
              ? index.lists.get(scope)!.label
              : title(node)}
          </h3>
        </div>
        {sequence && controls(node, list, "block")}
        {free && (
          <IconButton
            label="Remove block"
            textLabel="Remove"
            onClick={() => edit(() => removeBlock(frame, index, node.id))}
          >
            <Trash2 />
          </IconButton>
        )}
      </div>
      {!start && owner && index.owner.get(scope) !== owner && (
        <button className="link" onClick={() => select(owner.id)}>
          In {title(owner)} <ChevronRight />
        </button>
      )}
      {node.kind === "Program" && (
        <p className="muted">
          {index.lists.get(scope)?.items.length
            ? "Select a block to change its properties. Connect arrows to reorder steps."
            : index.lists.get(scope)?.role === "file"
              ? "Add Main to start a program, or add a function or declaration."
              : "Add a statement or a value from Blocks."}
        </p>
      )}
      {free && (
        <p className="warning">
          Connect this output to an input or remove the block before applying.
        </p>
      )}
      {fields(node).map((field) => property(node, field))}
      {definition && (
        <button className="link" onClick={() => open(bodies(definition)[0])}>
          <CornerDownRight />
          Open {named(definition)} definition
        </button>
      )}
      {params && (
        <section>
          <h4>Parameters</h4>
          {params.items.slice(0, limit).map((child, i) => (
            <div className="visual-parameter" key={child.id}>
              <div className="visual-row">
                <b>Parameter {i + 1}</b>
                <span className="fill" />
                {controls(child, params, "parameter " + (i + 1))}
              </div>
              <div className="visual-row">
                {fields(child).map((field) =>
                  property(
                    child,
                    field,
                    "Parameter " + (i + 1) + " " + field.label.toLowerCase(),
                  ),
                )}
              </div>
            </div>
          ))}
          <button
            className="link"
            onClick={() =>
              addItem(params, parameter(uniqueName(index, "input")))
            }
          >
            <Plus />
            Add parameter
          </button>
        </section>
      )}
      {(sockets.length > 0 || collection) && (
        <section>
          <h4>Inputs</h4>
          {sockets.slice(0, limit).map(({ label, value }, i) => {
            const socket = portKey("input", value.id);
            const parameter = parameters?.[i];
            const simple = ["Number", "Text", "Reference"].includes(value.kind);
            return (
              <div key={value.id} className="visual-input">
                <div className="visual-row">
                  <button
                    className="visual-value"
                    title={"Inspect " + label}
                    onClick={() => select(value.id)}
                  >
                    {label}{" "}
                    <small>
                      {(parameter && named(parameter)) || value.kind}
                    </small>
                    <ChevronRight />
                  </button>
                  <span className="fill" />
                  <IconButton
                    label={"Replace " + label}
                    textLabel="Wire"
                    aria-pressed={pending === socket}
                    onClick={() => port(socket)}
                  >
                    <Waypoints />
                  </IconButton>
                  <IconButton
                    label={"Disconnect " + label}
                    textLabel="Free"
                    onClick={() =>
                      edit(() => ({
                        ...frame,
                        draft: detach(draft, value.id, scope),
                        selected: value.id,
                      }))
                    }
                  >
                    <Unplug />
                  </IconButton>
                </div>
                {simple ? (
                  <div className="visual-inline">
                    {property(value, fields(value)[0], label)}
                  </div>
                ) : (
                  <button
                    className="visual-subvalue"
                    onClick={() => select(value.id)}
                  >
                    <code>{emit(value, indent).slice(0, 180)}</code>
                  </button>
                )}
                {collection && controls(value, collection, label.toLowerCase())}
              </div>
            );
          })}
          {collection && (
            <button
              className="link"
              onClick={() => addItem(collection, number())}
            >
              <Plus />
              {collection.role === "items" ? "Add item" : "Add argument"}
            </button>
          )}
        </section>
      )}
      {Math.max(sockets.length, params?.items.length ?? 0) > limit && (
        <button className="link" onClick={() => show((n) => n + 24)}>
          Show more inputs
        </button>
      )}
      {!collection &&
        ["Variable", "Array", "Return"].includes(node.kind) &&
        (sockets.length ? (
          <button className="link" onClick={() => extend(removeValue)}>
            <Trash2 />
            Remove value
          </button>
        ) : (
          <button className="link" onClick={() => extend(addValue)}>
            <Plus />
            Add value
          </button>
        ))}
      {!!branches.length &&
        node.kind !== "Program" &&
        (!start || branches.length > 1) && (
          <section>
            <h4>Boards</h4>
            {branches.map((part) => (
              <button
                key={part.id}
                disabled={part.id === scope}
                className="link"
                onClick={() => open(part)}
              >
                <CornerDownRight />
                Open {part.label} ({part.items.length})
              </button>
            ))}
          </section>
        )}
      {node.kind === "If" && branches.length === 1 && (
        <button className="link" onClick={() => extend(addElse)}>
          <Plus />
          Add else
        </button>
      )}
      {sequence && (
        <>
          {node.kind !== "Function" && (
            <button
              onClick={() =>
                edit(() => {
                  const next = duplicate(draft, node.id);
                  return {
                    draft: next.draft,
                    ...location(next.draft, indexDraft(next.draft), next.id),
                  };
                })
              }
            >
              <Copy />
              Duplicate block
            </button>
          )}
          {destinations.length > 0 && (
            <select
              aria-label="Move block to board"
              value=""
              onChange={(event) => {
                const destination = index.lists.get(event.target.value)!;
                edit(() => {
                  const next = move(
                    draft,
                    node.id,
                    destination.id,
                    destination.items.length,
                  );
                  return {
                    draft: next,
                    ...location(next, indexDraft(next), node.id),
                  };
                });
              }}
            >
              <option value="" disabled>
                Move to board…
              </option>
              {destinations.map(({ list, label }) => (
                <option key={list.id} value={list.id}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </>
      )}
      {preview.length > 0 && (
        <section>
          <h4>Generated code</h4>
          <pre aria-label="Block source">
            {preview.slice(0, 4000)}
            {preview.length > 4000 ? "\n…" : ""}
          </pre>
        </section>
      )}
    </aside>
  );
}
