// Workspaces: named groups of spaces, kept in shared state so every sidebar copy agrees.
// null selection = "All". Memberships survive spaces going away (a machine offline).

import { shared, setShared } from "herdr";

export function workspaces() {
  const raw = shared("workspaces");
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(w => w && typeof w.id === "string" && typeof w.name === "string")
    .map(w => ({ id: w.id, name: w.name, spaces: Array.isArray(w.spaces) ? w.spaces.filter(id => typeof id === "string") : [] }));
}

const save = list => setShared("workspaces", list);

export const selectedWorkspace = () => {
  const id = shared("workspace.selected");
  return workspaces().some(w => w.id === id) ? id : null;
};

export const inWorkspace = spaceId => {
  const id = selectedWorkspace();
  if (id === null) return true;
  return workspaces().find(w => w.id === id)?.spaces.includes(spaceId) ?? false;
};

// Agents of a worktree belong to its main space's workspace, like the space row does.
export const agentInWorkspace = a => inWorkspace(a.space) || inWorkspace((shared("space.worktrees") ?? {})[a.space] ?? "");

// A space is bound when it or its main checkout (worktrees follow their main) is a member.
export const isBound = (id, wt, wsList = workspaces()) => wsList.some(w => w.spaces.includes(id) || w.spaces.includes(wt[id] ?? ""));

export const selectWorkspace = id => setShared("workspace.selected", id);

// View settings (sort/group/filter) are kept per workspace; "all" is its own scope.
export const viewScope = () => selectedWorkspace() ?? "all";
export const viewKey = key => `${key}:${viewScope()}`;

export function createWorkspace(name) {
  const id = `w${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
  save([...workspaces(), { id, name, spaces: [] }]);
  return id;
}

export const renameWorkspace = (id, name) => save(workspaces().map(w => (w.id === id ? { ...w, name } : w)));

export function deleteWorkspace(id) {
  save(workspaces().filter(w => w.id !== id));
  if (shared("workspace.selected") === id) setShared("workspace.selected", null);
}

export function toggleMember(wsId, spaceId) {
  save(workspaces().map(w => {
    if (w.id !== wsId) return w;
    const has = w.spaces.includes(spaceId);
    return { ...w, spaces: has ? w.spaces.filter(s => s !== spaceId) : [...w.spaces, spaceId] };
  }));
}