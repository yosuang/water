import { mock, test, expect } from "bun:test";

// Universal gpui element: every builder call returns the same chainable stub.
const chain = new Proxy(() => {}, {
  get: (_t, p) => (p === Symbol.toPrimitive ? () => "" : chain),
  apply: () => chain,
});
mock.module("gpui-kit", () => ({ div: () => chain, svg: () => chain }));
mock.module("gpui-base", () => ({ v_flex: () => chain, h_flex: () => chain }));

const store = {};
const moves = [];
mock.module("herdr", () => ({
  spaces: () => SPACES,
  machines: () => [],
  panes: () => [],
  shared: k => store[k],
  setShared: (k, v) => { store[k] = v; },
  run: (cmd, args) => { moves.push([cmd, args]); },
  checking: () => true,
  window: () => null,
  layoutOptions: () => ({}),
  openOverlay: () => {},
  exec: async () => ({ code: 1 }),
  hc: async () => ({ code: 1 }),
  watchFolder: () => new Promise(() => {}),
}));
globalThis.localStorage = { getItem: () => null, setItem: () => {} };

const repo = JSON.stringify([null, "/repo/.git"]);
const git = {
  [JSON.stringify([null, "/repo"])]: { name: "repo", branch: "main", ahead: 0, behind: 0, repo, linked: false },
  [JSON.stringify([null, "/repo/wt"])]: { name: "repo", branch: "feat", ahead: 0, behind: 0, repo, linked: true },
};
// wt is a worktree of main; free is unbound. Order puts wt away from its main.
const SPACES = [
  { id: "wt", name: "wt", folder: "/repo/wt", tabs: [] },
  { id: "free", name: "free", folder: "/free", tabs: [] },
  { id: "main", name: "main", folder: "/repo", tabs: [] },
];
store.workspaces = [{ id: "w1", name: "cs", spaces: ["main"] }];

const { SpaceList } = await import("./spaces.js");
const { isBound } = await import("./workspaces.js");

test("isBound scopes to the given workspace list", () => {
  const [w1] = store.workspaces;
  const w2 = { id: "w2", name: "other", spaces: [] };
  expect(isBound("main", {}, [w1])).toBe(true);
  expect(isBound("main", {}, [w2])).toBe(false);
  expect(isBound("wt", { wt: "main" }, [w1])).toBe(true);
  expect(isBound("free", {})).toBe(false);
});
const list = () => { const l = new SpaceList({}, true); l.git = { ...git }; return l; };
const ids = rows => rows.filter(r => r.space).map(r => r.id);

test("unbound filter drops worktrees of bound mains, counts stay aligned", () => {
  store["spaces.filterUnbound:all"] = true;
  store["spaces.group:all"] = "workspace";
  const l = list();
  const rows = l.rows({}, false, SPACES);
  expect(ids(rows)).toEqual(["free"]);
  expect(l.visibleCount).toBe(1);
});

test("worktrees publish from the full list even while the filter hides them", () => {
  store["spaces.filterUnbound:all"] = true;
  list().rows({}, false, SPACES);
  expect(store["space.worktrees"]).toEqual({ wt: "main" });
});

test("unbound filter keeps worktrees of unbound mains, nested under them", () => {
  store.workspaces = [];
  store["spaces.filterUnbound:all"] = true;
  store["spaces.group:all"] = "workspace";
  const l = list();
  const rows = l.rows({}, false, SPACES);
  expect(ids(rows)).toEqual(["free", "main", "wt"]);
  expect(rows.find(r => r.id === "wt").h).toBe(28);
  expect(l.visibleCount).toBe(3);
  store.workspaces = [{ id: "w1", name: "cs", spaces: ["main"] }];
});

test("a filtered subset never rewrites the global order", () => {
  store.workspaces = [];
  store["spaces.group:all"] = "none";
  store["spaces.filterUnbound:all"] = true;
  moves.length = 0;
  list().rows({}, false, SPACES);
  expect(moves).toEqual([]);
  // Positive control: without the filter the nesting reorder still runs.
  store["spaces.filterUnbound:all"] = false;
  list().rows({}, false, SPACES);
  expect(moves.length).toBeGreaterThan(0);
  store.workspaces = [{ id: "w1", name: "cs", spaces: ["main"] }];
});
