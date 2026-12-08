import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle, InputState, Input } from "gpui-base";
import { agents, checking, closeOverlay, keys, layout, openOverlay, props, run, shared, spaces, theme, updates, window } from "herdr";
import { AgentList, groupedBySpace } from "./agents.js";
import { SidebarMenu, formatShortcut, icon } from "./menus.js";
import { SpaceList, letterMark, wsFill } from "./spaces.js";
import { workspaces, selectedWorkspace, selectWorkspace, createWorkspace, renameWorkspace, agentInWorkspace } from "./workspaces.js";
import { SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, sidebarMode, rememberWidth, toggleSidebar } from "./sidebar.js";

export default class SheetSide extends View {
  init(_props, cx) {
    const options = props();
    if (options?.wsDialog) {
      this.wsDialog = { mode: options.wsDialog, id: options.workspace ?? null };
      const current = this.wsDialog.mode === "rename" ? workspaces().find(w => w.id === this.wsDialog.id)?.name ?? "" : "";
      this.wsText = current;
      this.wsInput = InputState.new({ value: current });
      if (current) this.wsInput.set_selected_range({ start: 0, end: current.length });
      this.wsInput.on("change", (_e, cx) => { this.wsText = this.wsInput.value(); cx.notify(); });
      this.wsInput.on("submit", () => this.saveWs());
      this.wsInput.focus();
      this.wsHandle = cx.focus_handle();
      return;
    }
    if (options?.menu) { this.menu = new SidebarMenu(options, cx); return; }
    this.part = options?.part ?? "spaces";
    const persist = !checking();
    if (this.part === "spaces") {
      this.spaces = new SpaceList(cx, persist);
      this.scroll = ScrollHandle.new();
    } else if (this.part === "agents") {
      this.agents = new AgentList(cx, persist);
    }
  }

  button(t, id, glyph, label, action) {
    return h_flex().id(id).size(26).flex_none().items_center().justify_center().rounded(7)
      .text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().tooltip(label)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(icon(glyph, 15));
  }

  search(t, mac, width) {
    const hint = formatShortcut(keys().find(k => k.section === "global" && k.action === "app.palette")?.keys, mac);
    return h_flex().id("sheet-search").h(28).flex_1().min_w(0).items_center().px(9).gap(8).rounded(7)
      .bg(t.hover).text_color(t.dim).hover(s => s.bg(t.selected).text_color(t.foreground)).cursor_pointer()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run("app.palette"))
      .child(image("frame/welcome/herdr.png").size(16).rounded(4).flex_none())
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child("Search or run"))
      .when(Boolean(hint) && width >= 210, el => el.child(div().flex_none().text_size(11).child(hint)));
  }

  top(t, narrow, mac, width) {
    const label = narrow ? "Expand sidebar" : sidebarMode() === "hide" ? "Hide sidebar" : "Fold sidebar";
    const toggle = this.button(t, "sheet-sidebar-toggle", "sidebar", label,
      toggleSidebar);
    const hasLights = mac && !window()?.fullscreen;
    if (narrow) {
      // The bottom expand button stays clear of the native title bar at any zoom.
      const rail = h_flex().size_full().justify_center();
      return hasLights && window()?.titlebar === "none" ? rail : rail.pt(11).items_center().child(toggle);
    }

    // The window buttons take this row's left side, so the search field sits under them.
    // pt(11): the row's middle meets the tab labels' (46 - 35/2), one line across the top.
    if (hasLights) return h_flex().size_full().pt(11).pr(8).items_center().justify_end().child(toggle);
    return h_flex().size_full().pt(11).pl(10).pr(8).gap(3).items_center().child(this.search(t, mac, width)).child(toggle);
  }

  // "Agents 12": the window has no status row to count them. Grouped by space, no
  // "Needs you" group says how many need you, so the heading does.
  saveWs() {
    const name = this.wsText.trim();
    if (name) {
      if (this.wsDialog.mode === "rename") renameWorkspace(this.wsDialog.id, name);
      else selectWorkspace(createWorkspace(name));
    }
    closeOverlay(props().overlay);
  }

  wsDialogRender(t) {
    const button = (id, text, primary, action) => h_flex().id(id).h(32).px(14).items_center().rounded(8)
      .border_1().border_color(primary ? t.solid : t.input).bg(primary ? t.solid : t.raised)
      .text_color(primary ? t.solid_foreground : t.foreground).text_size(12.5).font_medium().cursor_pointer()
      .hover(s => s.opacity(0.88)).on_click(action).child(text);
    return v_flex().id("ws-dialog").track_focus(this.wsHandle).w_full().min_h(0).p(18).bg(t.popover).text_color(t.foreground)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(props().overlay); cx.stop_propagation(); } })
      .child(h_flex().items_center()
        .child(div().flex_1().text_size(15).font_semibold().child(this.wsDialog.mode === "rename" ? "Rename workspace" : "New workspace"))
        .child(div().text_size(11).text_color(t.dim).child("Esc")))
      .child(div().pt(16).pb(7).text_size(11.5).text_color(t.dim).child("Name"))
      .child(Input.new(this.wsInput).h(36).px(10).rounded(9).border_1().border_color(t.accent).bg(t.background).text_size(12.8).text_color(t.foreground))
      .child(h_flex().pt(20).gap(8).justify_end()
        .child(button("ws-cancel", "Cancel", false, () => closeOverlay(props().overlay)))
        .child(button("ws-save", "Save", true, () => this.saveWs())));
  }

  // The workspace cards: their own layout block, so the line under them drags like Spaces/Agents.
  // Whole card rows only at the current height; the rest waits behind "N more".
  workspaces(t) {
    const all = spaces();
    // Same rule as the list: worktrees count toward their main space's workspace.
    const wt = shared("space.worktrees") ?? {};
    const cards = [{ id: null, name: "All", count: all.length },
      ...workspaces().map(w => ({ id: w.id, name: w.name, count: all.filter(s => w.spaces.includes(s.id) || w.spaces.includes(wt[s.id] ?? "")).length }))];
    const pairs = [];
    for (let i = 0; i < cards.length; i += 2) pairs.push(cards.slice(i, i + 2));
    const H = this.wsH ?? 120;
    // Below one row + a "more" row, the count moves into the heading so a card always stays.
    const tight = H < 118;
    const fit = this.wsExpanded || Math.floor((H - 38) / 56) >= pairs.length
      ? pairs.length : tight ? Math.min(1, pairs.length) : Math.max(0, Math.floor((H - 62) / 56));
    const hidden = cards.length - pairs.slice(0, fit).reduce((n, p) => n + p.length, 0);
    const moreRow = (label, action) => h_flex().id("ws-more").h(18).flex_none().items_center().justify_center()
      .text_size(11).text_color(t.dim).hover(s => s.text_color(t.foreground)).cursor_pointer()
      .on_click((_e, cx) => { action(); cx.notify(); }).child(label);
    const inner = v_flex().flex_none().px(8).pb(8).gap(6)
      .on_size_change((size, cx) => {
        // Follow the content only when nothing is hidden; a dragged-smaller block keeps its size.
        if (hidden > 0 && !this.wsExpanded && !tight) return;
        const px = findNode(layout(), "workspaces")?.size?.px;
        const want = Math.min(420, Math.max(94, Math.ceil(size.height)));
        if (px !== undefined && Math.abs(px - want) > 1) run("layout.resize", { id: "workspaces", px: want });
      })
      .child(this.heading(t, h_flex().gap(6).items_center().child(icon("layers", 12).text_color(t.dim)).child("Workspaces"))
        .child(h_flex().gap(3).items_center()
          .when(tight && hidden > 0, el => el.child(h_flex().id("ws-more-top").h(18).px(5).items_center().rounded(4)
            .text_size(11).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
            .on_click((_e, cx) => { this.wsExpanded = true; cx.notify(); }).child(`${hidden} more`)))
          .child(this.button(t, "ws-new", "plus", "New workspace", () => openOverlay({ mod: "ws-side", kind: "dialog", width: 360, props: { wsDialog: "new" } })))))
      .children(pairs.slice(0, fit).map(pair => h_flex().gap(6)
        .children([...pair.map(c => this.wsCard(t, c)), ...(pair.length === 1 ? [div().flex_1().min_w(0)] : [])])))
      .when(this.wsExpanded, el => el.child(moreRow("Show less", () => { this.wsExpanded = false; })))
      .when(!this.wsExpanded && hidden > 0 && !tight, el => el.child(moreRow(`${hidden} more`, () => { this.wsExpanded = true; })));
    if (this.wsExpanded) return v_flex().size_full().min_h(0).overflow_y_scrollbar().mode("hover").child(inner);
    return v_flex().size_full().min_h(0)
      .on_size_change((size, cx) => { this.wsH = size.height; cx.notify(); })
      .child(inner);
  }

  wsCard(t, c) {
    const on = selectedWorkspace() === c.id;
    const fill = wsFill(t, c.id);
    return v_flex().id(`ws-${c.id ?? "all"}`).flex_1().min_w(0).h(50).p(7).gap(4).rounded(8)
      .bg(on ? t.selected : t.surface).border(1).border_color(on ? t.accent : t.border)
      .cursor_pointer().hover(s => s.bg(t.hover))
      .on_click(() => selectWorkspace(c.id))
      .when(c.id !== null, el => el.on_mouse_down("right", () => openOverlay({ mod: "ws-side", kind: "popup", width: 200, props: { menu: "workspace", workspace: c.id } })))
      .child(h_flex().gap(6).items_center()
        .child(letterMark(c.name, fill, 16, 9.5))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.foreground).child(c.name)))
      .child(div().text_size(10.5).text_color(t.dim).child(`${c.count} ${c.count === 1 ? "space" : "spaces"}`));
  }

  agentsTitle(t) {
    const list = agents().filter(agentInWorkspace);
    const needs = groupedBySpace() ? list.filter(a => a.status === "blocked").length : 0;
    return h_flex().gap(6).items_center().child(icon("terminal", 12).text_color(t.dim)).child("Agents")
      .when(list.length > 0, el => el.child(div().text_color(t.dim).opacity(0.8).child(String(list.length))))
      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`${needs} ${needs === 1 ? "needs" : "need"} you`)));
  }

  heading(t, title) {
    return h_flex().h(30).flex_none().px(8).items_center().justify_between()
      .text_size(11.5).font_medium().text_color(t.dim).child(title);
  }

  footer(t, narrow) {
    const machine = spaces().find(s => s.active)?.machine ?? null;
    const label = machine ?? "This computer";
    const openMachines = () => openOverlay({ mod: "ws-side", kind: "popup", width: 220, height: 320,
      props: { menu: "machines" } });
    const settings = this.button(t, "sheet-settings", "settings", "Settings", () => run("app.settings"))
      .relative().when(Boolean(updates().app.ready), el => el.child(div().absolute().top(3).right(3).size(5).rounded_full().bg(t.accent)));
    if (narrow) return h_flex().size_full().items_center().justify_center()
      .child(this.button(t, "sheet-machines", machine ? "server" : "monitor", label, openMachines).w(22))
      .child(settings.w(22));

    // A hairline like the one over Agents: a long list ends here instead of running into the footer.
    return h_flex().size_full().px(8).items_center().justify_between().border_t(1).border_color(t.border)
      .child(h_flex().id("sheet-machines").h(28).min_w(0).px(8).gap(9).items_center().rounded(7)
        .text_size(12.5).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().on_click(openMachines)
        .child(icon(machine ? "server" : "monitor", 15))
        .child(div().min_w(0).truncate().child(label)).child(icon("chevron-down", 13)))
      .child(settings);
  }

  revealSpace() {
    if (this.spaces.activeAt >= 0) this.scroll.scroll_to_item(this.spaces.activeAt);
  }

  cancelSpaceDrag(cx) {
    if (this.spaces.pressed === null) return;
    this.spaces.pressed = this.spaces.over = null;
    cx.notify();
  }

  spaceList(t, narrow, mac, width) {
    const searchRow = mac && !narrow && !window()?.fullscreen;
    const allSpaces = spaces();
    const spaceRows = this.spaces.rows(t, narrow, allSpaces);
    const active = allSpaces.find(s => s.active)?.id;
    // Whole rows only at rest; each group owns its "N more"/"Show less", headers always show.
    const MORE_H = 18;
    const H = this.listH ?? 320;
    const groups = [];
    for (const r of spaceRows) {
      if (r.pre) groups.push({ id: r.grp, header: r, rows: [] });
      else {
        const id = r.grp ?? "flat";
        if (!groups.length || groups.at(-1).id !== id) groups.push({ id, header: null, rows: [] });
        groups.at(-1).rows.push(r);
      }
    }
    const suffix = new Array(groups.length + 1).fill(0);
    for (let i = groups.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + (groups[i].header?.h ?? 0) + (groups[i].rows.length ? MORE_H : 0);
    // A folded or empty open group has nothing to "show less" of: back to the capped rest view.
    if (this.openGroup != null && !groups.some(g => g.id === this.openGroup && g.rows.length > 0)) this.openGroup = null;
    const expanded = narrow || this.openGroup != null || suffix[0] > H;
    const moreRow = (label, action) => h_flex().id("spaces-more").h(MORE_H).flex_none().items_center().justify_center()
      .text_size(11).text_color(t.dim).hover(s => s.text_color(t.foreground)).cursor_pointer()
      .on_click((_e, cx) => { action(); cx.notify(); }).child(label);
    let children;
    if (expanded) {
      children = [];
      for (const g of groups) {
        if (g.header) children.push(g.header.el);
        children.push(...g.rows.map(r => r.el));
        if (this.openGroup != null && g.id === this.openGroup) children.push(moreRow("Show less", () => { this.openGroup = null; }));
      }
    } else {
      children = [];
      let used = 0;
      let openActive = null;
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        // Reserve every later group's header + more row so nothing lands clipped.
        const avail = H - used - suffix[i + 1] - (g.header?.h ?? 0);
        if (g.header) { children.push(g.header.el); used += g.header.h; }
        let k = 0, sum = 0;
        while (k < g.rows.length) {
          const need = sum + g.rows[k].h + (k + 1 < g.rows.length ? MORE_H : 0);
          if (need > avail) break;
          sum += g.rows[k].h; k++;
        }
        children.push(...g.rows.slice(0, k).map(r => r.el));
        used += sum;
        if (g.rows.length - k > 0) {
          children.push(moreRow(`${g.rows.length - k} more`, () => { this.openGroup = g.id; }));
          used += MORE_H;
          if (g.rows.some(r => r.id === active)) openActive = g.id;
        }
      }
      // Looking at a space hidden by its group's cap opens that group and scrolls to it.
      if (openActive != null) { this.openGroup = openActive; this.revealed = undefined; }
    }
    if (active !== this.revealed || this.spaces.activeAt !== this.revealedAt || this.narrow !== narrow) {
      this.revealed = active;
      this.revealedAt = this.spaces.activeAt;
      this.narrow = narrow;
      if (expanded) this.revealSpace();
    }
    return v_flex().size_full().min_h(0).text_size(13)
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") this.cancelSpaceDrag(cx);
      })
      .when(searchRow, el => el.child(h_flex().flex_none().px(8).child(this.search(t, mac, width))))
      .child(this.heading(t, narrow ? "" : h_flex().gap(6).items_center()
        .child(icon("folder", 12).text_color(t.dim)).child("Spaces")
        .child(div().text_color(t.dim).opacity(0.8).child(String(this.spaces.visibleCount ?? allSpaces.length))))
        .mt(1).mx(narrow ? 0 : 8)
        .when(narrow, el => el.justify_center().px(0))
        .child(h_flex().gap(3).items_center()
          .child(this.button(t, "sheet-new-space", "plus", "New space", () => run("space.new")))
          .when(!narrow, el => el.child(h_flex().id("spaces-view-menu").size(26).flex_none().items_center().justify_center().rounded(7)
            .text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
            .tooltip("Sort, group and filter spaces")
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click(() => openOverlay({ mod: "ws-side", kind: "popup", width: 220, height: 192, props: { menu: "spaces" } }))
            .child(svg("mods/ws-side/more.svg").size(15).flex_none())))))
      .child(v_flex().id("sheet-spaces").flex_1().min_h(0).px(narrow ? 0 : 8)
        .when(expanded, el => el.overflow_y_scrollbar().mode("hover").track_scroll(this.scroll))
        .on_size_change((size, cx) => {
          this.listH = size.height;
          if (expanded && this.spaces.activeAt >= 0) this.revealSpace();
          cx.notify();
        })
        .on_mouse_up("left", (_e, cx) => this.cancelSpaceDrag(cx))
        .children(children));
  }

  agentList(t, narrow) {
    const grouped = groupedBySpace();
    const sort = this.button(t, "sheet-agent-sort", grouped ? "layers" : "clock",
      `Sort agents: ${grouped ? "Grouped by space" : "Priority"}`,
      () => openOverlay({ mod: "agents", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }));
    return v_flex().size_full().min_h(0).text_size(13)
      .when(!narrow, el => el.child(this.heading(t, this.agentsTitle(t)).mx(8).mt(6).child(sort)))
      .when(!narrow && agents().length === 0, el => el.child(div().px(16).text_size(12).line_height("18px").text_color(t.dim)
        .tooltip("Older versions and agents inside tmux may not report it.")
        .child("Agents show up here once they report their status.")))
      .child(v_flex().id("sheet-agents").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").children(this.agents.rows(t, narrow)))
      .when(narrow, el => el.child(h_flex().h(28).flex_none().items_center().justify_center()
        .child(div().id("sheet-agents-expand").text_color(t.dim).hover(s => s.text_color(t.foreground)).tooltip("Expand sidebar")
          .on_click(toggleSidebar).child("»"))));
  }

  render() {
    const t = theme();
    if (this.wsDialog) return this.wsDialogRender(t);
    if (this.menu) return this.menu.render(t);
    const root = layout();
    const node = findNode(root, SIDEBAR.id);
    const width = node?.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    const narrow = !expanded(width);
    if (this.part === "top") {
      rememberWidth(root, node);
      // The strip is a layout block: fold it away with the rail, like the rest of the sidebar.
      const ws = findNode(root, "workspaces");
      if (ws && Boolean(ws.hidden) !== narrow) run(narrow ? "layout.hide" : "layout.show", { id: "workspaces" });
    }
    switch (this.part) {
      case "top": return this.top(t, narrow, window()?.platform === "macos", width);
      case "foot": return this.footer(t, narrow);
      case "agents": return this.agents ? this.agentList(t, narrow) : div().size_full();
      case "workspaces": return this.workspaces(t);
      default: return this.spaces ? this.spaceList(t, narrow, window()?.platform === "macos", width) : div().size_full();
    }
  }
}
