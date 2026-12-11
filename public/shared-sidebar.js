/**
 * Shared sidebar contract for authenticated, public and statement navigation.
 * Dashboard remains the canonical visual reference.
 */
const icons = {
  "personal-due.html": '<path d="M4 4h16v16H4zM8 8h8M8 12h5M8 16h3"/>',
  "proof.html": '<path d="M7 3h8l4 4v14H7zM15 3v5h5M10 14l2 2 4-4"/>',
  "payment.html": '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M3 10h18M7 14h3"/>',
  "admin.html": '<path d="M12 3 4 6v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6zM9 12l2 2 4-4"/>',
  "statement.html": '<path d="M6 3h9l4 4v14H6zM15 3v5h5M9 12h7M9 16h7"/>',
  "member.html": '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  "login.html": '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
};
const svg = path => '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>';

export function applySharedSidebar(sidebar, { ariaLabel = "Main navigation" } = {}) {
  if (!sidebar) return null;
  sidebar.classList.add("sidebar-panel", "dashboard-sidebar");
  sidebar.setAttribute("aria-label", ariaLabel);

  const nav = sidebar.querySelector("nav");
  if (nav) {
    nav.classList.add("sidebar-nav");
    nav.setAttribute("aria-label", ariaLabel);
    const current = location.pathname.split("/").pop() || "index.html";
    nav.querySelectorAll("a[href]").forEach(link => {
      const href = (link.getAttribute("href") || "").split("#")[0];
      if (href === current) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
      if (!link.querySelector(".ui-icon")) {
        const path = icons[href];
        if (path) link.insertAdjacentHTML("afterbegin", svg(path));
      }
    });
  }

  const footer = sidebar.querySelector(".sidebar-footer");
  if (footer) {
    footer.classList.add("sidebar-footer");
    let utilities = footer.querySelector(".sidebar-utility-grid");
    if (!utilities) {
      utilities = document.createElement("div");
      utilities.className = "sidebar-utility-grid";
      const account = footer.querySelector(".sidebar-account");
      const logout = footer.querySelector("#statementLogoutBtn, .public-drawer-logout, #logoutBtn");
      [...footer.children].forEach(child => {
        if (child !== account && child !== logout) utilities.append(child);
      });
      if (logout) footer.insertBefore(utilities, logout);
      else footer.append(utilities);
    } else {
      utilities.classList.add("sidebar-utility-grid");
    }
  }

  return sidebar;
}
