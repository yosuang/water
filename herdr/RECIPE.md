# Workspaces

A Herdr layout that adds a workspace layer to the shipped sidebar: a card strip of
workspaces above Spaces, card-style like a board picker. Selecting a workspace scopes
both the Spaces list and the Agents list to its member spaces; worktrees follow their
main space everywhere. Groups fold, cap to whole rows with per-group "N more / Show
less", and a ⋯ menu per workspace controls sort / group / filter. Everything else is
the shipped Herdr (main) layout, cloned.

![Workspaces](preview.svg)

## What you see

Left sidebar (default 268 px, drag-resizable, folds to a rail):

- **Top row (46 px)**: shipped search/palette field and sidebar toggle (`ws-side` part `top`).
- **Workspaces block** (auto-height ≈ 94 px with one card row, min 94, max 420, draggable
  boundary): heading "Workspaces" (11.5 px, dim, layers icon) with a `+` button; cards two
  per row, 50 px tall, radius 8, 1 px border (accent + selected bg when active), each with
  a 16 px letter/emoji mark, 12 px name, 10.5 px "N spaces" count. `All` is always first
  (teal mark) and means "no scope". More than 4 cards fold behind an 18 px "N more" /
  "Show less" row. The divider under this block is invisible at rest
  (`#00000000`, hover/active `accent`) and drags like the Spaces–Agents one.
- **Spaces block**: heading "Spaces" + live count + `⋯` view-menu button (`more.svg`,
  three dots, rightmost) + `+` new space. With Group by Workspace on, each workspace gets
  a 26 px section header (mt 4): 14 px workspace mark, name, member count, fold chevron;
  unbound spaces collect under an "Unbound" header with a neutral dot. Space rows 30 px
  (worktree rows 28 px, indented with a branch icon): left mark is the workspace's own
  18 px letter icon for members, a neutral 9 px dim dot (or the name's leading emoji) for
  unbound spaces; `+n` beside the mark when a space belongs to several workspaces;
  git tail (repo · branch · ↑↓) unchanged from shipped. Each group caps to whole rows and
  owns its 18 px "N more" / "Show less" row; headers are never capped away.
- **Agents block**: shipped agents list (priority/grouped sort, pins, helpers) filtered to
  the selected workspace, including agents running in member worktrees.
- **Footer (32 px)**: shipped machine picker + settings.

Right side: shipped `tabs` bar (30 px), the active tab's terminals in pane frames
(gap 6, radius 6, 1 px border, accent focus border, `lone: true`), hidden Files/Changes
panel stack. No theme/fonts set: the person's settings.json decides the look.

## How it behaves

- **Card click** selects the workspace (`All` clears the scope). **Right-click card**:
  Rename / Delete (name dialog; delete only removes the grouping, never spaces).
  **`+` in the Workspaces heading**: name dialog, creates and selects the workspace.
- **Right-click space → Workspaces**: expands a check list of workspaces; clicking toggles
  membership and keeps the menu open. Esc closes.
- **New spaces auto-join** the workspace that was selected when they were created
  (detected within 250 ms, before the row appears). Spaces created under `All` stay
  unbound. Machines that connect mid-session are excluded (their spaces are old, not new).
- **Section headers fold/unfold** their group on click; folds persist (localStorage
  `ws.folded`). Folding the open group clears its "Show less" and returns to the capped view.
- **⋯ view menu** (per workspace, scope name shown as first header row): Sort → Name
  (unchecked = current order), Group by → Workspace (unchecked = flat), Filter →
  "Unbound only". Unchecked is the default; choices persist per scope in shared state.
  Sort/group are display-only: they never rewrite the global space order, so manual
  drag-reorder still owns the order when grouping is off.
- **Caps**: at rest only whole rows render; each group's hidden members wait behind its
  own "N more"; clicking it opens that group in a scrolling list with "Show less" at the
  group's end. Selecting a space hidden by a cap opens its group and scrolls to it.
- **Worktrees** nest under their main space (shipped behavior) and inherit its workspace
  for scope, group headers, card counts and agent filtering.
- **Rail** (sidebar < 160 px): the Workspaces block hides (`layout.hide`/`show` driven by
  the top part); spaces/agents render their shipped rail cells with workspace marks.
- Agent statuses, pins, helper folds, machine groups, search, pane commands: unchanged
  shipped behavior.

## Built from

- `layouts/workspaces.json`: clone of shipped `main` (`cloned_from` kept). Tree:
  `root` row → `sidebar` column (`sidebar-top`, `sidebar-lists` column with hover-only
  divider → `spaces-group` column with hover-only divider → `workspaces` block
  (px 120, min 94, max 420) + `spaces` block (weight 1, min 90), then `agents` block
  (weight 1, min 90); `sidebar-footer`) and `work` column (`tabs` block 30 px mod `tabs`,
  `work-body` → `sheet` row → `main` tab block with pane frame + hidden `panel` stack of
  shipped `files`/`changes`). Sidebar blocks use mod `ws-side` with props
  `part: top | workspaces | spaces | agents | foot`.
- `mods/ws-side/` (clone of shipped `sheet-side`, extended): `main.js` (parts, workspace
  cards, dialogs, caps), `spaces.js` (SpaceList: git tails, worktree nesting, grouping,
  folding, caps pairs, auto-join), `agents.js` (scoped AgentList), `menus.js`
  (SidebarMenu: space menu + Workspaces submenu, workspace menu, spaces view menu),
  `sidebar.js` (unchanged helpers), `workspaces.js` (shared-state model + scope helpers),
  `more.svg` (three-dot trigger), `preview.png`. `mod.json` = `{"place":"none"}`.
- Shipped mods/assets used: `tabs`, `sheet-pane`, `files`, `changes`, `agents` (sort menu
  overlay), `workspace-chrome` icons (chevrons, plus, layers, clock, search, spinner…).
- herdr APIs: `spaces/agents/terminals/panes/machines/focused/theme/layout/settings/keys/
  window/updates`, `shared/setShared`, `openOverlay/closeOverlay`, `run`, `exec`, `hc`,
  `watchFolder`, `layoutOptions`, `setAgentOrder`, `checking`. Commands: `space.new/
  select/move/close/rename`, `pane.focus`, `layout.resize/hide/show`, `app.settings`,
  `terminal.pin` via `hc label`.
- Shared state keys: `workspaces` (`[{id,name,spaces[]}]`), `workspace.selected`,
  `spaces.sort:<scope>`, `spaces.group:<scope>`, `spaces.filterUnbound:<scope>`
  (scope = workspace id or `all`), `space.worktrees` (worktree space id → main space id,
  published by the spaces copy from its git scan, written only on change).
  localStorage: `ws.folded`, plus shipped keys. No keys.json added.

## Watch out

- **Auto-join baselines**: `bornScope` must be null-ed for every space alive when the mod
  copy starts (constructor) AND for everything present at first full layout load
  (`bootLoading`, because `spaces()` is empty at app start). Recording `bornScope` must
  not depend on `shown` (git can resolve in <250 ms). Skipping any of these mass-joins
  existing spaces into the selected workspace on restart or hot reload.
- **Cap math is exact-height math**: space row 30, worktree row 28, rail cell 26, section
  header 26+mt4=30, more/less 18, workspace card 50 + gap 6 = 56 per row, heading 30,
  strip pb 8. Rest view reserves each later group's header+more (suffix sums) before
  giving a group rows, else headers land clipped. If you change any height, change the
  constants in `main.js`/`spaces.js` together.
- **One cluster key everywhere**: worktrees cluster by their MAIN space (`grp` tag set in
  `ordered()`); sort, section headers, scope filter, agent filter and card counts must all
  use it (own membership for non-worktrees). Using own membership anywhere splits
  worktrees into "Unbound" and desyncs counts. The unbound filter and card counts share
  `isBound` (workspaces.js); `space.worktrees` is published from the full space list, never
  from a filtered or scoped subset, and a filtered view never rewrites the global order.
- Dividers are hover-only by design (`color:"#00000000"`); a visible resting line was
  explicitly rejected.
- The layout sets no theme/fonts; it inherits the person's settings. Workspaces themselves
  are person data in shared.json — a fresh install starts with only `All`.
- `run()` returns null: creation ids are not observable at call time, hence the
  appearance-based auto-join on the existing 250 ms `checkNew` tick (no extra timer).

## Done when

- `herdr-app check <home>/mods/ws-side` exits 0.
- `layout.switch workspaces` shows the card strip, `All` selected, full space list.
- Creating a workspace, adding a space via its right-click menu, and selecting the card
  scopes Spaces and Agents to exactly its members (worktree included).
- Creating a space while scoped joins that workspace; restarting or hot-reloading while
  scoped does not change any membership.
- Folding every group leaves only headers, no orphan "Show less"; card counts equal the
  scoped list counts.
